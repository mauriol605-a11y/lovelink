import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth, useData } from "../context.jsx";
import { Avatar, Icon, ago, hhmm, seen } from "../ui.jsx";

const EMOJIS = ["😊", "😂", "😍", "😘", "😉", "🥰", "😎", "🙈", "👋", "👍", "🔥", "❤️", "💋", "🥂", "🌹", "✨"];

function List({ activeId }) {
  const { matches } = useData();
  const [nonLus, setNonLus] = useState(false);
  const liste = nonLus ? matches.filter((m) => m.unread > 0) : matches;
  return (
    <div className="convs">
      <header className="pagebar"><h1>Messages</h1>
        <button className="m-filter" onClick={() => setNonLus(!nonLus)} aria-pressed={nonLus}><Icon n="filter" size={19} /> {nonLus ? "Non lus" : "Tous"}</button>
      </header>
      {matches.length === 0 && (
        <div className="emptyview d-empty">
          <img className="d-empty-img" src="/img/messages-empty.webp" width="720" height="510" alt="" />
          <h2>Aucune conversation</h2>
          <p>Lorsque quelqu'un vous envoie un message, il apparaîtra ici.</p>
          <div className="d-sep" aria-hidden="true"><i /><Icon n="heart" size={18} fill /><i /></div>
          <Link to="/app/decouvrir" className="btn d-refresh"><Icon n="search" size={22} /> Découvrir des profils <Icon n="chev" size={18} /></Link>
        </div>
      )}
      {matches.length > 0 && liste.length === 0 && <p className="m-none">Aucun message non lu.</p>}
      {liste.map((m) => (
        <Link key={m.id} to={`/app/messages/${m.id}`} className={`conv ${m.id === activeId ? "on" : ""}`}>
          <Avatar u={m} size={54} online={m.online} />
          <span className="grow"><strong>{m.pseudo}</strong><small className={m.unread ? "unread" : ""}>{m.last_body || "Nouveau match : dites bonjour !"}</small></span>
          <span className="rt">{ago(m.last_at || m.matched_at)}{m.unread > 0 && <em>{m.unread}</em>}</span>
        </Link>
      ))}
    </div>
  );
}

function Chat({ other }) {
  const { user, say } = useAuth();
  const { refresh } = useData();
  const nav = useNavigate();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [emoji, setEmoji] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sending, setSending] = useState(false);
  const last = useRef(0);
  const box = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    let alive = true;
    last.current = 0;
    const pull = () =>
      api.messages(other.id, last.current).then((d) => {
        if (!alive || !d.messages.length) return;
        last.current = d.messages[d.messages.length - 1].id;
        setMsgs((m) => [...m, ...d.messages]);
        refresh();
      }).catch(() => {});
    pull();
    const t = setInterval(pull, 2500);
    return () => { alive = false; clearInterval(t); };
  }, [other.id, refresh]);

  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" }); }, [msgs.length]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true); setText(""); setEmoji(false);
    try {
      await api.send(other.id, body);
      const d = await api.messages(other.id, last.current);
      if (d.messages.length) { last.current = d.messages[d.messages.length - 1].id; setMsgs((m) => [...m, ...d.messages]); }
    } catch (er) { say(er.message); setText(body); } finally { setSending(false); }
  };
  const leave = () => { refresh(); nav("/app/messages", { replace: true }); };
  const block = async () => { try { await api.block(other.id); say(`${other.pseudo} est bloqué(e).`); leave(); } catch (e) { say(e.message); } };
  const report = async () => {
    const reason = window.prompt("Qu'est-ce qui ne va pas avec ce profil ?");
    if (!reason) return;
    try { await api.report(other.id, reason); say("Merci, on regarde ça. Le profil est bloqué pour vous."); leave(); } catch (er) { say(er.message); }
  };

  return (
    <div className="chat">
      <header className="chat-head">
        <Link to="/app/messages" className="iconbtn only-mob" aria-label="Retour"><Icon n="back" size={22} /></Link>
        <Avatar u={other} size={44} online={other.online} />
        <div className="grow"><strong>{other.pseudo}</strong><small className={other.online ? "on" : ""}>{seen(other)}</small></div>
        <div className="menu-wrap">
          <button className="iconbtn" onClick={() => setMenu(!menu)} aria-label="Options" aria-expanded={menu}><Icon n="dots" size={22} /></button>
          {menu && <div className="pop right" onMouseLeave={() => setMenu(false)}><button onClick={block}>Bloquer</button><button onClick={report}>Signaler</button></div>}
        </div>
      </header>

      <div className="chat-body" ref={box}>
        <div className="chat-intro"><Avatar u={other} size={84} ring /><h3>Match avec {other.pseudo}</h3><p>Dites bonjour ! Retrouvez-vous d'abord dans un lieu public et n'envoyez jamais d'argent.</p></div>
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.from_id === user.id ? "me" : "them"}`}>
            {m.from_id !== user.id && <Avatar u={other} size={30} />}
            <div><p className="bub">{m.body}</p><time>{hhmm(m.created_at)}</time></div>
          </div>
        ))}
      </div>

      {emoji && <div className="emojis">{EMOJIS.map((e) => <button key={e} type="button" onClick={() => { setText((t) => t + e); input.current?.focus(); }}>{e}</button>)}</div>}
      <form className="chat-form" onSubmit={send}>
        <div className="cf-box">
          <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Écrire un message…" aria-label="Message" />
          <button type="button" className="iconbtn" onClick={() => setEmoji(!emoji)} aria-label="Émojis" aria-pressed={emoji}><Icon n="smile" size={22} /></button>
        </div>
        <button className="sendbtn" disabled={!text.trim() || sending} aria-label="Envoyer"><Icon n="send" size={20} /></button>
      </form>
    </div>
  );
}

export default function Messages() {
  const { id } = useParams();
  const { matches } = useData();
  const other = id ? matches.find((m) => m.id === id) : null;
  return (
    <section className={`msgs ${id ? "has-chat" : ""}`}>
      <List activeId={id || null} />
      <div className="msg-pane">
        {other ? <Chat key={other.id} other={other} /> : (
          <div className="pane-empty"><Icon n="chat" size={44} /><p>{id && matches.length ? "Cette conversation n'existe plus." : "Choisissez une conversation"}</p></div>
        )}
      </div>
    </section>
  );
}
