// Only ChatDirectory checks this, at start. The validated session supplies both the lookup name
// and numeric identity. A renamed or recycled login can never qualify a different account.
export const MEMBER_TTL = 24 * 60 * 60 * 1000;
export const checkMembership = async (env, login, id, ask = fetch) => {
  if (!env.CHAT_MEMBERS_TOKEN) return null;
  try {
    const res = await ask("https://api.github.com/orgs/OogaBoogaX/memberships/" + encodeURIComponent(login), {
      headers: { Authorization: "Bearer " + env.CHAT_MEMBERS_TOKEN, Accept: "application/vnd.github+json",
        "User-Agent": "OogaBoogaLand-Chat" }, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(4500),
    });
    if (res.status === 404) return false;
    if (!res.ok) return null;
    const member = await res.json();
    return member.state === "active" && member.user?.id === id;
  } catch { return null; }
};
