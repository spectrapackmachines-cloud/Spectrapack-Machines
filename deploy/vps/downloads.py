"""Validate released installers, preserve immutable files and atomically update feeds."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import yaml

METADATA = ('android-release.json', 'desktop-release.json', 'desktop/latest.yml')


def digest(path, algorithm='sha256'):
    value = hashlib.new(algorithm)
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            value.update(block)
    return value


def validate(release, downloads):
    manifests = {}
    for platform in ('android', 'desktop'):
        metadata = json.loads((release / 'public/downloads' / f'{platform}-release.json').read_text(encoding='utf-8-sig'))
        version = metadata.get('versionName', '')
        if not re.fullmatch(r'\d+\.\d+\.\d+', version) or not re.fullmatch(r'[a-f0-9]{64}', metadata.get('sha256', '')):
            raise ValueError('Invalid release version or checksum')
        filename = f'Spectra-CRM-{version}.apk' if platform == 'android' else f'Spectra-CRM-Desktop-{version}-x64-Setup.exe'
        relative = Path(filename) if platform == 'android' else Path('desktop') / filename
        expected = f'https://spectrapackmachines.com/downloads/{relative.as_posix()}'
        legacy = f'https://github.com/spectrapackmachines-cloud/Spectrapack-Machines/releases/download/desktop-{version}/{filename}'
        if metadata.get('url') != expected and not (platform == 'desktop' and metadata.get('url') == legacy):
            raise ValueError('Untrusted installer location')
        target = downloads / relative
        source = release / 'public/downloads' / relative
        candidate = target if target.is_file() else source
        if not candidate.is_file() or digest(candidate).hexdigest() != metadata['sha256']:
            raise ValueError(f'Missing or mismatched released installer: {relative}')
        if platform == 'android' and (type(metadata.get('versionCode')) is not int or metadata['versionCode'] < 1):
            raise ValueError('Invalid Android version code')
        manifests[platform] = (metadata, candidate, filename)
    metadata, installer, filename = manifests['desktop']
    feed = yaml.safe_load((release / 'public/downloads/desktop/latest.yml').read_text())
    if not isinstance(feed, dict) or not isinstance(feed.get('files'), list) or len(feed['files']) != 1 or not isinstance(feed['files'][0], dict):
        raise ValueError('Invalid Windows update feed')
    file = feed['files'][0]
    expected_hash = base64.b64encode(digest(installer, 'sha512').digest()).decode()
    if feed.get('version') != metadata['versionName'] or feed.get('sha512') != expected_hash or file.get('sha512') != expected_hash:
        raise ValueError('Windows feed version or integrity mismatch')
    if feed.get('path') != filename or file.get('url') != filename:
        raise ValueError('Windows feed must reference its matching same-origin installer')
    if file.get('size') != installer.stat().st_size:
        raise ValueError('Windows feed installer size mismatch')


def main():
    mode, release_name, downloads_name = sys.argv[1:]
    release, downloads = Path(release_name).resolve(), Path(downloads_name).resolve()
    source = release / 'public/downloads'
    previous = release / '.previous-downloads'
    downloads.mkdir(parents=True, exist_ok=True)
    if mode == 'stage':
        validate(release, downloads)
        for entry in source.rglob('*'):
            if entry.is_symlink():
                raise ValueError('Download links are not permitted')
            if not entry.is_file():
                continue
            relative = entry.relative_to(source)
            if relative.as_posix() in METADATA:
                continue
            target = downloads / relative
            target.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
            target.parent.chmod(0o755)
            if target.exists():
                if entry.suffix.lower() in ('.apk', '.exe', '.blockmap') and digest(entry).digest() != digest(target).digest():
                    raise ValueError(f'Released installer is immutable: {relative}')
                continue
            shutil.copyfile(entry, target)
            target.chmod(0o644)
    elif mode == 'promote':
        validate(release, downloads)
        previous.mkdir(mode=0o700, exist_ok=True)
        for name in METADATA:
            target, saved = downloads / name, previous / name
            saved.parent.mkdir(parents=True, exist_ok=True)
            target.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
            target.parent.chmod(0o755)
            if target.exists():
                shutil.copyfile(target, saved)
            else:
                saved.with_suffix(saved.suffix + '.absent').touch()
            temporary = target.with_name(target.name + f'.{os.getpid()}.tmp')
            shutil.copyfile(source / name, temporary)
            temporary.chmod(0o644)
            os.replace(temporary, target)
    elif mode == 'rollback':
        for name in METADATA:
            target, saved = downloads / name, previous / name
            if saved.is_file():
                temporary = target.with_name(target.name + f'.{os.getpid()}.tmp')
                shutil.copyfile(saved, temporary)
                temporary.chmod(0o644)
                os.replace(temporary, target)
            elif saved.with_suffix(saved.suffix + '.absent').exists():
                target.unlink(missing_ok=True)
    else:
        raise ValueError('Invalid download publication operation')
    print(f'DOWNLOADS_{mode.upper()}_OK')


if __name__ == '__main__':
    main()
