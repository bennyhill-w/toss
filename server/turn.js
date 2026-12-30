export async function getIceServers() {
  const res = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${process.env.TURN_KEY_ID}/credentials/generate-ice-servers`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.TURN_KEY_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl: 3600 }),
    },
  );
  if (!res.ok) throw new Error(`TURN request failed: ${res.status}`);
  const { iceServers } = await res.json();
  return iceServers.map((server) => ({
    ...server,
    urls: [server.urls].flat().filter((url) => !/:53(?:\?|$)/.test(url)),
  }));
}
