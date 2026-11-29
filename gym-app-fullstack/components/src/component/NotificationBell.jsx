import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { fmtSchedule } from "../context/ClassesContext";

const API     = "http://localhost:3000/api";
const POLL_MS = 30000; // Ask the server for new notifications every 30 seconds

// "2026-11-29T19:20:25Z" → "5 min ago"
function timeAgo(iso) {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1)  return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

// "Hi, do you offer personal training..." → first 60 characters
function preview(text, max = 60) {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function NotificationBell({ onOpenDashboard }) {
  const { token, user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [items, setItems] = useState([]);
  const [open, setOpen]   = useState(false);
  const [fresh, setFresh] = useState([]);   // ids that were unread when the list was opened
  const boxRef = useRef(null);

  // Load now, then every 30 seconds while logged in.
  // Admins see unread contact messages; everyone else sees their own notifications.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const url = isAdmin ? `${API}/messages` : `${API}/notifications`;

    const load = async () => {
      try {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data)) setItems(data);
      } catch (err) {
        console.error("notifications error:", err);
      }
    };

    load();
    const timer = setInterval(load, POLL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [token, isAdmin]);

  // Close the list when clicking anywhere else on the page
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const unreadMessages = isAdmin ? items.filter((m) => !m.is_read) : [];
  const unread = isAdmin ? unreadMessages.length : items.filter((n) => !n.seen).length;

  const toggle = async () => {
    const opening = !open;
    setOpen(opening);

    // Admins only preview messages here; they are marked as read in the dashboard
    if (isAdmin || !opening || unread === 0) return;

    // Remember which ones were new so they stay highlighted while the list is open
    setFresh(items.filter((n) => !n.seen).map((n) => n.id));

    // For members, opening the list counts as reading it
    try {
      const res = await fetch(`${API}/notifications/read`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setItems((prev) => prev.map((n) => ({ ...n, seen: true })));
    } catch (err) {
      console.error("mark read error:", err);
    }
  };

  const goToDashboard = () => {
    setOpen(false);
    onOpenDashboard?.();
  };

  return (
    <div className="notif" ref={boxRef}>
      <button
        className="notif-bell"
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      >
        🔔
        {unread > 0 && <span className="notif-count">{unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <p className="notif-title">Notifications</p>

          {isAdmin ? (
            <>
              {unreadMessages.length === 0 ? (
                <p className="notif-empty">No new messages.</p>
              ) : (
                <ul className="notif-list">
                  {unreadMessages.slice(0, 5).map((m) => (
                    <li key={m.id} className="notif-item notif-item--new">
                      <p className="notif-headline">✉️ New message from <strong>{m.name}</strong></p>
                      <p className="notif-detail">“{preview(m.message)}”</p>
                      <p className="notif-meta">{timeAgo(m.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
              <button className="notif-footer" onClick={goToDashboard}>
                Open Manage Dashboard →
              </button>
            </>
          ) : items.length === 0 ? (
            <p className="notif-empty">No notifications yet.</p>
          ) : (
            <ul className="notif-list">
              {items.map((n) => (
                <li key={n.id} className={`notif-item ${fresh.includes(n.id) ? "notif-item--new" : ""}`}>
                  <p className="notif-headline">🎉 You're in! <strong>{n.title}</strong></p>
                  <p className="notif-detail">
                    {fmtSchedule(String(n.date).slice(0, 10), String(n.start_time).slice(0, 5))}
                  </p>
                  <p className="notif-meta">Moved from the waitlist · {timeAgo(n.promoted_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;