/** Every official page that can be shared, with the words on its own link image. */
export type OgPage = { title: string; card: string; line: string; icon: string; tone: "pc" | "pp" };
export const OG: Record<string, OgPage> = {
  browse: { title: "Browse", card: "every listing", line: "Items, keys, currency and services from reviewed sellers", icon: "store", tone: "pc" },
  docs: { title: "Docs", card: "read me first", line: "Short guides to buying, selling and staying safe", icon: "book", tone: "pp" },
  "how-it-works": { title: "How it works", card: "five steps", line: "From picking a listing to paying the seller. The money moves last", icon: "route", tone: "pc" },
  support: { title: "Support", card: "real people", line: "Open a request and a staff member answers you", icon: "headset", tone: "pp" },
  assistant: { title: "Assistant", card: "quick answers", line: "Ask how something works. Staff can join when you need them", icon: "sparkles", tone: "pc" },
  sell: { title: "Sell here", card: "keep your price", line: "You earn your full listing price. The buyer pays the fee", icon: "tag", tone: "pp" },
  donate: { title: "Donate", card: "cat food", line: "Help keep the lights on at Lootera", icon: "heart", tone: "pp" },
  login: { title: "Sign in", card: "welcome back", line: "Your orders, chats and saved cart are waiting", icon: "login", tone: "pc" },
  signup: { title: "Join Lootera", card: "new account", line: "Pick a name, verify your email and start trading", icon: "userplus", tone: "pp" },
  forgot: { title: "Reset password", card: "locked out?", line: "We email you a code to set a new password", icon: "key", tone: "pc" },
  terms: { title: "Terms of Service", card: "the rules", line: "What you agree to when you use Lootera", icon: "scroll", tone: "pc" },
  privacy: { title: "Privacy", card: "your data", line: "What we store, why we store it and how to delete it", icon: "lock", tone: "pp" },
  cookies: { title: "Cookies", card: "not the edible kind", line: "The few cookies we set and what each one does", icon: "cookie", tone: "pc" },
  "buyer-protection": { title: "Buyer Protection", card: "payment hold", line: "Keeps your money safe until you say the order arrived", icon: "shield", tone: "pp" },
  refunds: { title: "Refunds", card: "money back", line: "When you get a refund and how long it takes", icon: "undo", tone: "pp" },
  disputes: { title: "Disputes", card: "report a problem", line: "How staff look at both sides and decide", icon: "gavel", tone: "pc" },
  "seller-agreement": { title: "Seller Agreement", card: "the deal", line: "What sellers and Lootera promise each other", icon: "handshake", tone: "pc" },
  "seller-rules": { title: "Seller Rules", card: "play fair", line: "How to list, deliver and talk to buyers", icon: "list", tone: "pp" },
  "prohibited-products": { title: "Not allowed", card: "banned items", line: "What nobody can sell on Lootera", icon: "ban", tone: "pc" },
  about: { title: "About Lootera", card: "who we are", line: "A calmer place to trade digital goods", icon: "info", tone: "pp" },
};
