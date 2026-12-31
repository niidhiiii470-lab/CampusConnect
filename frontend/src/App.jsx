import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Compass, GraduationCap, LayoutDashboard, LoaderCircle, MapPin, Megaphone, Music2, Palette, RefreshCw, Search, Shield, Ticket, Users, X, Zap } from 'lucide-react';

const API = 'https://campusconnect-819l.onrender.com';
const CATEGORIES = ['All Events', 'Tech & AI', 'Music & Arts', 'Design & Build'];
const VISUALS = [
  { category: 'Tech & AI', image: 'photo-1522071820081-009f0129c71c', tint: '#e7efe4' },
  { category: 'Music & Arts', image: 'photo-1514525253161-7a46d19cd819', tint: '#efe9df' },
  { category: 'Tech & AI', image: 'photo-1581091226825-a6a2a5aee158', tint: '#e7efe4' },
  { category: 'Design & Build', image: 'photo-1531482615713-2afd69097998', tint: '#eee9de' },
  { category: 'Tech & AI', image: 'photo-1516321318423-f06f85e504b3', tint: '#e7efe4' },
  { category: 'Music & Arts', image: 'photo-1516280440614-37939bbacd81', tint: '#efe9df' },
];
const uuid = () => globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
function getGuestId() { let id = localStorage.getItem('quadpulse_guest_id'); if (!id) { id = uuid(); localStorage.setItem('quadpulse_guest_id', id); } return id; }
function pick(o, keys, fallback = '') { for (const k of keys) if (o?.[k] !== undefined && o[k] !== null) return o[k]; return fallback; }
function eventModel(raw, i = 0) {
  const visual = VISUALS[i % VISUALS.length];
  return { ...raw, id: pick(raw, ['id', 'event_id']), title: pick(raw, ['title', 'name'], 'Campus event'), description: pick(raw, ['description', 'details'], ''), category: pick(raw, ['category', 'type'], visual.category), date: pick(raw, ['date', 'event_date', 'starts_at', 'start_time']), location: pick(raw, ['location', 'venue'], 'Campus venue'), organizer: pick(raw, ['organizer', 'host', 'club_name'], 'Campus community'), capacity: Number(pick(raw, ['capacity', 'total_seats', 'max_attendees'], 0)) || 0, image: raw?.image_url || raw?.image || `https://images.unsplash.com/${visual.image}?auto=format&fit=crop&w=900&q=80`, visual };
}
const listFrom = value => Array.isArray(value) ? value : (value?.events || value?.registrations || value?.data || value?.attendees || []);
function dateLabel(value) { if (!value) return 'Date to be announced'; const d = new Date(value); return Number.isNaN(d.valueOf()) ? String(value) : d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function categoryIcon(name) { return name.includes('Music') ? <Music2 size={15}/> : name.includes('Design') ? <Palette size={15}/> : name.includes('Tech') ? <span className="code-mark">‹›</span> : <Compass size={15}/>; }
async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const text = await response.text(); let body; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) { const error = new Error(body?.error || body?.message || `Request failed (${response.status})`); error.status = response.status; throw error; }
  return body;
}

export default function App() {
  const [view, setView] = useState('browse');
  const [role, setRole] = useState('Student');
  const [events, setEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [selected, setSelected] = useState('');
  const [category, setCategory] = useState('All Events');
  const [query, setQuery] = useState('');
  const [attendeeQuery, setAttendeeQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionId, setActionId] = useState('');
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState('');
  const [rosterError, setRosterError] = useState('');
  const guestId = useMemo(getGuestId, []);

  const loadEvents = useCallback(async () => {
    setBusy(true); setError('');
    try { const result = await request('/api/events'); const rows = listFrom(result).map(eventModel); setEvents(rows); if (!selected && rows[0]) setSelected(String(rows[0].id)); }
    catch (e) { setError(`${e.message}. Check the API service and try again.`); }
    finally { setBusy(false); }
  }, [selected]);
  const loadRegistrations = useCallback(async () => {
    try { const result = await request(`/api/me/registrations?user_id=${encodeURIComponent(guestId)}`); setRegistrations(listFrom(result)); }
    catch (e) { setRegistrations([]); if (e.status !== 404) setError(`Your registrations could not be loaded: ${e.message}`); }
  }, [guestId]);
  useEffect(() => { loadEvents(); loadRegistrations(); }, []); // initial page data
  useEffect(() => {
    if (!selected || (view !== 'organizer' && view !== 'admin')) { setAttendees([]); setRosterError(''); return; }
    let active = true; setRosterError('');
    request(`/api/events/${encodeURIComponent(selected)}/registrations`).then(r => { if (active) setAttendees(listFrom(r)); }).catch(e => { if (active) { setAttendees([]); setRosterError(e.message); } });
    return () => { active = false; };
  }, [selected, view]);
  const registeredIds = useMemo(() => new Set(registrations.map(r => String(pick(r, ['event_id', 'eventId', 'id'], r?.event?.id || '')))), [registrations]);
  const activeEvent = events.find(e => String(e.id) === String(selected)) || events[0];
  const filtered = events.filter(e => (category === 'All Events' || e.category.toLowerCase().includes(category.split(' ')[0].toLowerCase())) && `${e.title} ${e.location} ${e.organizer} ${e.category}`.toLowerCase().includes(query.toLowerCase()));
  const openSeats = e => Math.max(0, e.capacity - (Number(pick(e, ['registrations_count', 'attendee_count', 'registered_count'], 0)) || 0));
  async function openDetail(event) { setSelected(String(event.id)); try { await request(`/api/events/${encodeURIComponent(event.id)}`); } catch (e) { setNotice({ kind: 'error', text: `Event details unavailable: ${e.message}` }); } }
  async function register(event) {
    setActionId(String(event.id)); setNotice(null);
    try { await request('/api/registrations', { method: 'POST', body: JSON.stringify({ user_id: guestId, event_id: event.id }) }); setNotice({ kind: 'success', text: `Your place at ${event.title} is reserved.` }); await loadRegistrations(); await loadEvents(); }
    catch (e) { setNotice({ kind: e.status === 409 ? 'info' : 'error', text: e.status === 409 ? 'You already have a place at this event.' : `Could not reserve a seat: ${e.message}` }); if (e.status === 409) await loadRegistrations(); }
    finally { setActionId(''); }
  }
  const totalAttendees = attendees.length;

  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#browse" onClick={e => { e.preventDefault(); setView('browse'); }}><span className="brand-mark"><Zap size={19} fill="currentColor"/></span><span>QuadPulse</span></a><div className="workspace-pill"><span className="workspace-icon">{view === 'organizer' ? <Megaphone size={15}/> : view === 'admin' ? <Shield size={15}/> : <MapPin size={15}/>}</span>{view === 'organizer' ? 'Organizer workspace' : view === 'admin' ? 'Campus overview' : 'All campuses'}{view === 'browse' && <ChevronDown size={14}/>}</div>
      <nav className="nav-switch"><button className={view === 'browse' ? 'active' : ''} onClick={() => setView('browse')}>Browse events</button><button className={view === 'mine' ? 'active' : ''} onClick={() => { setView('mine'); loadRegistrations(); }}>My registrations <span className="nav-count">{registrations.length}</span></button></nav>
      <label className="role-picker"><GraduationCap size={16}/><select value={role} onChange={e => { setRole(e.target.value); setView(e.target.value === 'Organizer' ? 'organizer' : e.target.value === 'Admin' ? 'admin' : 'browse'); }} aria-label="Choose dashboard view"><option>Student</option><option>Organizer</option><option>Admin</option></select><ChevronDown size={14}/></label>
    </header>
    {notice && <div className={`toast ${notice.kind}`} role="status"><span>{notice.kind === 'success' ? <Check size={17}/> : <CircleHelp size={17}/>}</span>{notice.text}<button onClick={() => setNotice(null)} aria-label="Dismiss"><X size={16}/></button></div>}
    <main>
      {view === 'browse' && <>
        <section className="hero"><div><div className="eyebrow"><GraduationCap size={14}/> Student view · Instant seat reservation</div><h1>Discover what’s happening<br className="desktop-break"/> across campus today.</h1><p>Browse student events and save a spot. Your registrations stay together on this device.</p></div><div className="hero-stats"><div className="mini-stat"><span>Live events</span><strong>{events.length}</strong></div><div className="mini-stat"><span>Open seats</span><strong className="amber">{events.reduce((sum, e) => sum + openSeats(e), 0)}</strong></div></div></section>
        <div className="browse-tools"><div className="filters">{CATEGORIES.map(c => <button key={c} className={`filter ${category === c ? 'selected' : ''}`} onClick={() => setCategory(c)}>{categoryIcon(c)}{c}</button>)}</div><label className="search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search events, halls, or clubs…"/><kbd>/</kbd></label></div>
        {error && <div className="error-banner"><span>{error}</span><button onClick={loadEvents}><RefreshCw size={15}/> Retry</button></div>}
        {busy && !events.length ? <div className="loading"><LoaderCircle className="spin"/> Loading campus events…</div> : filtered.length ? <section className="event-grid">{filtered.map((event, i) => <EventCard key={event.id ?? i} event={event} index={i} registered={registeredIds.has(String(event.id))} loading={actionId === String(event.id)} onReserve={() => register(event)} onDetails={() => openDetail(event)}/>)}</section> : !error && <div className="empty"><CalendarDays size={26}/><h2>No events found</h2><p>Try another category or search term.</p></div>}
      </>}
      {view === 'mine' && <section className="page-section"><PageTitle icon={<Ticket/>} title="My registrations" subtitle="The campus events you’ve saved on this device." action={<button className="ghost-button" onClick={loadRegistrations}><RefreshCw size={15}/> Refresh</button>}/>{registrations.length ? <div className="registration-list">{registrations.map((r, i) => { const id = pick(r, ['event_id', 'eventId'], r?.event?.id); const e = events.find(x => String(x.id) === String(id)) || eventModel(r?.event || r, i); return <button className="registration-row" key={id || i} onClick={() => openDetail(e)}><span className="registration-icon"><Ticket size={18}/></span><span className="registration-info"><strong>{e.title}</strong><small>{dateLabel(e.date)} · {e.location}</small></span><span className="registered-chip"><Check size={14}/> Reserved</span><ArrowUpRight className="row-arrow" size={17}/></button>; })}</div> : <div className="empty"><Ticket size={26}/><h2>No registrations yet</h2><p>Browse events and reserve a seat to see it here.</p><button className="primary-button" onClick={() => setView('browse')}>Browse events</button></div>}</section>}
      {view === 'organizer' && <Organizer events={events} selected={selected} setSelected={setSelected} attendees={attendees} rosterError={rosterError} attendeeQuery={attendeeQuery} setAttendeeQuery={setAttendeeQuery} onSearch={() => setView('browse')} busy={busy} refresh={loadEvents}/>}
      {view === 'admin' && <Admin events={events} attendeeCount={totalAttendees} attendees={attendees} selected={selected} setSelected={setSelected} rosterError={rosterError} refresh={loadEvents} busy={busy}/>}
    </main>
    <footer><span><span className="footer-dot"/> Connected to CampusConnect API</span><span>Guest ID is stored only in this browser · <button onClick={() => { localStorage.removeItem('quadpulse_guest_id'); location.reload(); }}>Reset guest ID</button></span></footer>
  </div>;
}

function EventCard({ event, index, registered, loading, onReserve, onDetails }) {
  const used = Number(pick(event, ['registrations_count', 'attendee_count', 'registered_count'], 0)) || 0;
  const remaining = Math.max(0, event.capacity - used); const full = event.capacity > 0 && remaining === 0;
  const pct = event.capacity ? Math.min(100, used / event.capacity * 100) : 0;
  return <article className="event-card"><button className="card-image" onClick={onDetails} style={{ backgroundColor: event.visual.tint }} aria-label={`Details for ${event.title}`}><img src={event.image} alt="" loading={index > 2 ? 'lazy' : 'eager'} onError={e => { e.currentTarget.style.display = 'none'; }}/><span className="category-badge">{categoryIcon(event.category)}{event.category}</span></button><div className="card-body"><button className="event-title" onClick={onDetails}>{event.title}</button><p className="event-meta"><CalendarDays size={14}/>{dateLabel(event.date)}</p><p className="event-meta"><MapPin size={14}/>{event.location}</p><p className="host">Hosted by {event.organizer}</p><div className="seat-row"><span>Seats remaining</span><strong className={remaining < 15 ? 'amber' : ''}>{event.capacity ? `${remaining} / ${event.capacity} left` : 'Availability not provided'}</strong></div>{event.capacity > 0 && <div className="progress"><span className={remaining < 15 ? 'near-full' : ''} style={{ width: `${pct}%` }}/></div>}<button className={`reserve-button ${registered ? 'is-registered' : ''}`} disabled={loading || (full && !registered)} onClick={registered ? onDetails : onReserve}>{loading ? <LoaderCircle size={16} className="spin"/> : registered ? <><Check size={16}/> Registered · View spot</> : full ? 'Event full' : 'Reserve seat'}</button></div></article>;
}
function PageTitle({ icon, title, subtitle, action }) { return <div className="page-heading"><div><div className="page-icon">{icon}</div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>; }
function Organizer({ events, selected, setSelected, attendees, rosterError, attendeeQuery, setAttendeeQuery, onSearch, busy, refresh }) {
  const event = events.find(e => String(e.id) === String(selected)) || events[0]; const count = attendees.length; const capacity = event?.capacity || 0; const fill = capacity ? Math.round(count / capacity * 100) : 0;
  const people = attendees.filter(a => `${pick(a, ['email', 'participant_email', 'name'], '')} ${pick(a, ['role'], '')}`.toLowerCase().includes(attendeeQuery.toLowerCase()));
  return <section className="page-section"><PageTitle icon={<Megaphone/>} title="Organizer event analytics" subtitle="Track signups, seat fill, and attendee rosters for campus events." action={<><button className="primary-button" onClick={onSearch}><Search size={15}/> Search & register events</button><button className="icon-button" onClick={refresh} aria-label="Refresh events" disabled={busy}><RefreshCw size={16}/></button></>}/>
    <div className="metric-grid three"><Metric label="Total event signups" value={count} note="For selected event" tone="green"/><Metric label="Capacity filled" value={capacity ? `${fill}%` : '—'} note={event?.title || 'Select an event'} tone="amber"/><Metric label="Selected event" value={event?.title || 'No event'} note={capacity ? `${count} / ${capacity} claimed` : 'Capacity unavailable'} tone="plain"/></div>
    <div className="dashboard-columns"><section className="panel chart-panel"><div className="panel-heading"><div><h2>Event signup snapshot</h2><p>Live attendee count returned by the API</p></div><select className="event-select" value={selected || ''} onChange={e => setSelected(e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></div><div className="single-chart"><div className="chart-big">{count}<span> registrations</span></div><div className="bar-track"><span style={{ width: `${Math.min(fill || (count ? 100 : 0), 100)}%` }}/></div><div className="chart-foot"><span>0 attendees</span><span>{capacity || '—'} capacity</span></div></div></section><section className="panel capacity-panel"><div className="panel-heading"><div><h2>Seat capacity</h2><p>Live status for the selected event.</p></div><span className="capacity-icon"><Users size={18}/></span></div><div className="capacity-line"><span>Confirmed seats</span><strong>{count}</strong></div><div className="capacity-line"><span>Remaining capacity</span><strong className="amber">{capacity ? Math.max(0, capacity - count) : '—'}</strong></div><div className="progress large"><span style={{ width: `${Math.min(fill, 100)}%` }}/></div><p className="capacity-note">{rosterError ? `Roster unavailable: ${rosterError}` : capacity ? `${fill}% full · updated from live registrations.` : 'Choose an event with a published capacity.'}</p></section></div>
    <section className="panel table-panel"><div className="panel-heading"><div><h2>Registered attendees</h2><p>{event?.title || 'Select an event'} · {people.length} shown</p></div><label className="search table-search"><Search size={15}/><input value={attendeeQuery} onChange={e => setAttendeeQuery(e.target.value)} placeholder="Filter attendees by email…"/></label></div><AttendeeTable attendees={people} error={rosterError}/></section>
  </section>;
}
function Admin({ events, attendeeCount, attendees, selected, setSelected, rosterError, refresh, busy }) {
  const totalCapacity = events.reduce((s, e) => s + e.capacity, 0); const fill = totalCapacity ? Math.round(attendeeCount / totalCapacity * 100) : 0;
  const sorted = [...events].sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
  return <section className="page-section"><PageTitle icon={<Shield/>} title="Daily campus events & participation" subtitle="Monitor campus events and live participation data." action={<button className="icon-button" onClick={refresh} aria-label="Refresh dashboard" disabled={busy}><RefreshCw size={16}/></button>}/><div className="metric-grid four"><Metric label="Events in API" value={events.length} note="Across campus" tone="green"/><Metric label="Total capacity" value={totalCapacity || '—'} note="Published event seats" tone="plain"/><Metric label="Attendee records" value={attendeeCount} note="Selected event roster" tone="amber"/><Metric label="Capacity filled" value={totalCapacity ? `${fill}%` : '—'} note="Based on loaded roster" tone="green"/></div><section className="panel chart-panel admin-chart"><div className="panel-heading"><div><h2>Campus events</h2><p>Events and published capacity from the connected API</p></div><select className="event-select" value={selected || ''} onChange={e => setSelected(e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></div>{sorted.length ? <div className="admin-event-list">{sorted.map((e, i) => <button key={e.id} className={`admin-event ${String(e.id) === String(selected) ? 'chosen' : ''}`} onClick={() => setSelected(String(e.id))}><span className="admin-event-index">{String(i + 1).padStart(2, '0')}</span><span className="admin-event-main"><strong>{e.title}</strong><small><CalendarDays size={13}/>{dateLabel(e.date)}<MapPin size={13}/>{e.location}</small></span><span className="admin-capacity">{e.capacity || '—'}<small>seats</small></span><ArrowDownRight size={17}/></button>)}</div> : <div className="empty compact"><p>Events will appear here when the API responds.</p></div>}</section><section className="panel table-panel"><div className="panel-heading"><div><h2>Participation snapshot</h2><p>{attendees.length} roster records for selected event</p></div></div><AttendeeTable attendees={attendees} error={rosterError}/></section></section>;
}
function Metric({ label, value, note, tone }) { return <article className="metric"><span>{label}</span><strong className={tone}>{value}</strong><small>{note}</small></article>; }
function AttendeeTable({ attendees, error }) { return <div className="table-wrap">{error ? <div className="table-message"><CircleHelp size={18}/><span>The attendee endpoint did not return a roster. {error}</span></div> : attendees.length ? <table><thead><tr><th>Participant</th><th>Role</th><th>Registration</th></tr></thead><tbody>{attendees.map((a, i) => <tr key={a.id || a.user_id || i}><td>{pick(a, ['email', 'participant_email', 'name', 'user_id'], 'Participant')}</td><td><span className="role-tag">{pick(a, ['role'], 'Student')}</span></td><td>{dateLabel(pick(a, ['created_at', 'registered_at', 'registration_date']))}</td></tr>)}</tbody></table> : <div className="table-message"><Users size={18}/><span>No attendee records returned for this event.</span></div>}</div>; }
