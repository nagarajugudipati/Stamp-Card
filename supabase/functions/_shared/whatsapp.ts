// Trusted callers must load fresh consent. No HTTP handler or schedule is installed.
type Recipient = { phone: string; marketing: boolean; active: boolean };
type Config = {
  enabled?: string;
  token?: string;
  phoneId?: string;
  version?: string;
  template?: string;
  language?: string;
};
export async function sendOffer(
  member: Recipient,
  cfg: Config,
  transport: typeof fetch = fetch,
) {
  if (cfg.enabled !== "true" || !member.marketing || !member.active)
    return { sent: false };
  if (
    !cfg.token ||
    !cfg.template ||
    !cfg.language ||
    !/^v\d+\.\d+$/.test(cfg.version ?? "") ||
    !/^\d+$/.test(cfg.phoneId ?? "") ||
    !/^\d{8,15}$/.test(member.phone)
  )
    throw Error("WhatsApp configuration incomplete");
  const response = await transport(
    "https://graph.facebook.com/" +
      cfg.version +
      "/" +
      cfg.phoneId +
      "/messages",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + cfg.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: member.phone,
        type: "template",
        template: { name: cfg.template, language: { code: cfg.language } },
      }),
    },
  );
  if (!response.ok) throw Error("WhatsApp provider rejected request");
  return { sent: true };
}
