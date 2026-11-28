import { Link } from 'react-router';

const NavBar = () => (
  <nav className="relative flex shrink-0 items-center border-b border-gray-200 bg-white px-3 py-3 text-gray-900 sm:px-6">
    <Link
      to="/"
      className="rounded px-3 py-1.5 text-base font-bold tracking-tight transition-colors hover:bg-gray-100"
    >
      VIP
    </Link>

    {/* Right slot — pages portal action buttons here */}
    <div id="navbar-right" className="ml-auto flex items-center gap-3" />
  </nav>
);

export default NavBar;
