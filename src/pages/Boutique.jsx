import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../context.jsx";
import { Btn, Icon } from "../ui.jsx";

const fcfa = (n) => `${n.toLocaleString("fr-FR")} FCFA`;
const daysLeft = (t) => Math.max(0, Math.ceil((t - Date.now()) / 86400000));
const ICON = { boost: "bolt", coeurs: "heart", weekend: "calendar", diaspora: "pin", verif: "badge" };

function Top({ title }) {
  return <header className="pagebar"><Link to="/app/profil" className="iconbtn" aria-label="Retour"><Icon n="back" size={22} /></Link><h1>{title}</h1><span className="iconbtn ghost" /></header>;
}

// ───────── Boutique : Premium, boost, coups de cœur, badge vérifié, parrainage ─────────
export default function Boutique() {
  const { user, setUser, say } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [orders, setOrders] = useState([]);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    api.billing().then(setData).catch((e) => say(e.message));
    api.orders().then((d) => setOrders(d.orders)).catch(() => {});
  }, [say]);
  useEffect(() => { load(); }, [load]);

  // Retour de la page de paiement FedaPay : on vérifie le résultat (quelques essais, le temps que le paiement soit confirmé)
  const orderId = params.get("order");
  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    (async () => {
      for (let i = 0; i < 6 && alive; i++) {
        try {
          const d = await api.confirmPay(orderId);
          if (d.status === "paid") { setUser(d.user); say("Paiement reçu, merci !"); break; }
          if (d.status === "failed") { say("Le paiement n'a pas abouti. Vous n'avez pas été débité."); break; }
        } catch (e) { say(e.message); break; }
        await new Promise((r) => setTimeout(r, 2500));
      }
      if (alive) { setParams({}, { replace: true }); load(); }
    })();
    return () => { alive = false; };
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  const buy = async (id) => {
    setBusy(id);
    try {
      const d = await api.checkout(id);
      if (d.simulate) { // mode démonstration (développement)
        const r = await api.simulatePay(d.order);
        setUser(r.user); say("Achat simulé : aucun argent n'a été débité."); load();
      } else window.location.href = d.url;
    } catch (e) { say(e.message); } finally { setBusy(""); }
  };

  const b = data?.billing || user;
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); say(msg); } catch { say(text); } };
  const link = b.ref_code ? `${window.location.origin}/inscription?ref=${b.ref_code}` : "";

  return (
    <section className="page narrow-page">
      <Top title="Boutique & Premium" />

      {b.staff && (
        <div className="panel premium on">
          <div className="pr-head"><Icon n="star" fill size={22} /><h3>Compte équipe</h3></div>
          <p>Tout est offert : Premium, coups de cœur illimités, profil mis en avant et badge vérifié. Rien n'est payant pour vous.</p>
        </div>
      )}
      {!b.staff && <>

      <div className={`panel premium ${b.premium ? "on" : ""}`}>
        <div className="pr-head"><Icon n="star" fill size={22} /><h3>{b.premium ? (b.on_trial ? "Essai gratuit en cours" : "Premium actif") : "Premium terminé"}</h3></div>
        {b.premium
          ? <p>{b.on_trial ? `Il vous reste ${daysLeft(b.premium_until)} jour(s) d'essai gratuit.` : `Premium actif encore ${daysLeft(b.premium_until)} jour(s).`} Vous voyez qui vous a liké, vous avez le retour arrière et tous les filtres.</p>
          : <p>Votre essai est terminé. Les matchs, la messagerie et les favoris restent gratuits. Pour voir qui vous a liké, utiliser le retour arrière et les filtres, prenez un pass.</p>}
        <div className="pr-stats">
          <span><b>{b.hearts}</b> coup{b.hearts > 1 ? "s" : ""} de cœur</span>
          <span>{b.boost_until ? <><b>Boost</b> actif {Math.max(1, Math.ceil((b.boost_until - Date.now()) / 3600000))} h</> : "Pas de boost en cours"}</span>
        </div>
      </div>

      {data && !data.payments && <p className="banner err">Les paiements ne sont pas encore activés sur ce site.</p>}

      <div className="shop">
        {data?.products.filter((p) => p.id !== "verif").map((p) => (
          <article key={p.id} className={`item ${p.id === "weekend" ? "hot" : ""}`}>
            <div className="item-ic"><Icon n={ICON[p.id]} size={24} fill={p.id === "coeurs"} /></div>
            <div className="grow"><h4>{p.label}</h4><p>{p.info}</p></div>
            <Btn className="small" loading={busy === p.id} onClick={() => buy(p.id)} disabled={!data.payments}>{fcfa(p.amount)}</Btn>
          </article>
        ))}
      </div>
      <p className="muted small center-t">Paiement par Mobile Money (MTN MoMo, Moov Money…), sécurisé par FedaPay. Pas d'abonnement, pas de renouvellement automatique.</p>

      <div className="panel">
        <div className="pr-head"><span className="vbadge big"><Icon n="badge" size={22} /></span><h3>Profil vérifié</h3></div>
        {b.verified ? <p>Votre profil est vérifié : le badge est visible par tous les membres.</p> : (
          <>
            <p>Le badge rassure les autres membres et vous place devant dans la découverte. Notre équipe vérifie une pièce d'identité et un selfie, puis les supprime.</p>
            {b.verification === "pending" && <p className="banner ok">Votre demande est en cours d'examen (sous 48 h).</p>}
            {b.verification === "rejected" && <p className="banner err">{b.verification_note}</p>}
            {!b.verify_paid
              ? <Btn className="full" loading={busy === "verif"} onClick={() => buy("verif")} disabled={!data?.payments}>Se faire vérifier · {fcfa(data?.products.find((p) => p.id === "verif")?.amount ?? 1000)}</Btn>
              : b.verification !== "pending" && <button className="btn full" onClick={() => nav("/app/verification")}>Envoyer mes pièces</button>}
          </>
        )}
      </div>

      <div className="panel">
        <div className="pr-head"><Icon n="gift" size={22} /><h3>Parrainez, gagnez du Premium</h3></div>
        <p>Chaque ami qui s'inscrit avec votre code et termine son profil vous offre, à tous les deux, <b>{data?.referral_days ?? 7} jours de Premium</b> et <b>{data?.referral_hearts ?? 3} coups de cœur</b>.</p>
        {b.ref_code && (
          <>
            <div className="refcode"><code>{b.ref_code}</code><button className="btn ghost small" onClick={() => copy(b.ref_code, "Code copié.")}>Copier le code</button></div>
            <button className="btn full" onClick={() => copy(link, "Lien copié.")}>Copier mon lien d'invitation</button>
            <p className="muted small mt-s">{b.referral_count} ami{b.referral_count > 1 ? "s" : ""} parrainé{b.referral_count > 1 ? "s" : ""}.</p>
          </>
        )}
      </div>

      {orders.length > 0 && (
        <div className="panel">
          <h3>Mes achats</h3>
          {orders.map((o) => <div key={o.id} className="kv"><span>{new Date(o.at).toLocaleDateString("fr-FR")} · {o.label}</span><b>{o.status === "paid" ? fcfa(o.amount) : "en attente"}</b></div>)}
        </div>
      )}
      </>}
    </section>
  );
}
