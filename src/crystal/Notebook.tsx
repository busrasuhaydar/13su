// Phone notebook details: coloured index tabs on the page's right edge and the page number at the bottom.
// Shown only on phones (CSS); on a computer the side menu does this job.
import { Link, useLocation } from 'react-router-dom';
import { NAV, isActive } from './Nav';
import { Ring } from './Decor';

// same crystal jewel colours as these sections' menu icons on the computer
const TABS: { to: string; match: string; label: string; g: [string, string, string] }[] = [
  { to: '/', match: '/', label: 'Today', g: ['#FFB0D9', '#FF2E9A', '#A60056'] },
  { to: '/calendar/month', match: '/calendar', label: 'Calendar', g: ['#8AFFF5', '#00C9B8', '#006F65'] },
  { to: '/day', match: '/day', label: 'Plan', g: ['#FFC69E', '#FF6A00', '#8C3A00'] },
  { to: '/tasks', match: '/tasks', label: 'Tasks', g: ['#D3B5FF', '#8B3DFF', '#4600AE'] },
  { to: '/projects', match: '/projects', label: 'Projects', g: ['#D8FF8F', '#8CD600', '#4D7600'] },
  { to: '/gallery', match: '/gallery', label: 'Gallery', g: ['#AAC7FF', '#1F6BFF', '#00359D'] },
  { to: '/ideas', match: '/ideas', label: 'Ideas', g: ['#FFE49E', '#FFB800', '#8C6500'] },
  { to: '/pages', match: '/pages', label: 'Pages', g: ['#EBA6F2', '#C21FD1', '#6B1173'] },
  { to: '/inbox', match: '/inbox', label: 'Inbox', g: ['#91F6C2', '#0FB760', '#086535'] },
  { to: '/contacts', match: '/contacts', label: 'Contacts', g: ['#98E0FF', '#00A8F0', '#005C84'] },
];

export function IndexTabs() {
  const loc = useLocation();
  return (
    <nav className="cb-tabs" aria-label="Notebook tabs">
      {TABS.map((t) => {
        const on = t.match === '/' ? loc.pathname === '/' : loc.pathname.startsWith(t.match);
        return (
          <Link key={t.match} to={t.to} className={`cb-tab${on ? ' on' : ''}`} style={{ ['--g1' as string]: t.g[0], ['--g2' as string]: t.g[1], ['--g3' as string]: t.g[2] }} aria-label={t.label} aria-current={on ? 'page' : undefined}>
            <span>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function PageNumber() {
  const loc = useLocation();
  const i = NAV.findIndex((n) => isActive(loc.pathname, n));
  if (i < 0) return null;
  return <div className="cb-pageno" aria-hidden="true">— {i + 1} —</div>;
}

/** Chrome spiral rings along the page's left edge on a phone (the same rendered ring as the computer's spine). */
export function NotebookRings() {
  return <div className="cb-rings" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i}><Ring /></i>)}</div>;
}
