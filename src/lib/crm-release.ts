export const CRM_RELEASE = {
  id: 'crm-2026-12-26-app-updates',
  title: 'Windows and Android updates are ready',
  notes: 'Windows 1.4.2 and Android 1.6.2 support Update now inside CRM. Windows downloads, installs and reopens; Android downloads and opens its installation confirmation. Your login and data stay saved.',
  androidVersion: '1.6.2', desktopVersion: '1.4.2',
};
export function currentCrmRelease() {
  return {...CRM_RELEASE,id:process.env.VERCEL_DEPLOYMENT_ID || CRM_RELEASE.id};
}
