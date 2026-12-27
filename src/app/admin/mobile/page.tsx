import MobileCrm from './MobileCrm';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { canShowDeveloperNavigation } from '@/lib/developer-access';
export default async function MobileCrmPage() { return <MobileCrm canAccessDeveloper={canShowDeveloperNavigation(await getServerSession(authOptions))} />; }
