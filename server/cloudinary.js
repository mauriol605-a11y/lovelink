// Stockage des photos sur Cloudinary (optionnel). Actif si CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET sont définis ;
// sinon les photos restent dans MongoDB (GridFS).
import crypto from "node:crypto";

const cloud = process.env.CLOUDINARY_CLOUD_NAME;
const key = process.env.CLOUDINARY_API_KEY;
const secret = process.env.CLOUDINARY_API_SECRET;
const folder = process.env.CLOUDINARY_FOLDER || "lovelink";

export const cloudinaryEnabled = Boolean(cloud && key && secret);

const sign = (params) =>
  crypto.createHash("sha1")
    .update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&") + secret)
    .digest("hex");

// Envoie une image (data URI base64) et renvoie { public_id, url }
export async function uploadImage(dataUri, publicId) {
  const params = { folder, public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  form.set("file", dataUri);
  form.set("api_key", key);
  form.set("signature", sign(params));
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));
  const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `Cloudinary a répondu ${r.status}`);
  return { public_id: j.public_id, url: j.secure_url };
}

export async function deleteImage(publicId) {
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  form.set("api_key", key);
  form.set("signature", sign(params));
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));
  await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/destroy`, { method: "POST", body: form }).catch(() => {});
}
