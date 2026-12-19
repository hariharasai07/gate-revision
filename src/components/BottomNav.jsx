import { NavLink } from 'react-router-dom';

export default function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <NavLink
        to="/home"
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
      >
        <span className="nav-icon" aria-hidden="true">🏠</span>
        <span className="nav-label">Home</span>
      </NavLink>

      <NavLink
        to="/subjects"
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
      >
        <span className="nav-icon" aria-hidden="true">📚</span>
        <span className="nav-label">Subjects</span>
      </NavLink>

      <NavLink
        to="/add"
        className={({ isActive }) => `nav-item nav-add ${isActive ? 'active' : ''}`}
      >
        <span className="nav-add-pill" aria-hidden="true">+</span>
        <span className="nav-label">Add</span>
      </NavLink>

      <NavLink
        to="/progress"
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
      >
        <span className="nav-icon" aria-hidden="true">📈</span>
        <span className="nav-label">Progress</span>
      </NavLink>

      <NavLink
        to="/settings"
        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
      >
        <span className="nav-icon" aria-hidden="true">⚙️</span>
        <span className="nav-label">Settings</span>
      </NavLink>
    </nav>
  );
}
