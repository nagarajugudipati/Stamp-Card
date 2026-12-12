import {
  ArrowRight,
  Play,
  ScanLine,
  Gift,
  Users,
  ChevronDown,
  Star,
  Store,
  Menu,
} from "lucide-react";
import { Logo, Card, demo } from "./shared";
import { useState } from "react";
export function Landing({ enter }: { enter: (role: string) => void }) {
  const [menu, set] = useState(false);
  return (
    <>
      <header>
        <nav className="wrap">
          <Logo />
          <div
            className={"links " + (menu ? "open" : "")}
            onClick={() => set(false)}
          >
            <a href="#how">How it works</a>
            <a href="#benefits">Benefits</a>
            <a href="#refer">Refer & earn</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="actions">
            <button className="plain" onClick={() => enter("login")}>
              Log in
            </button>
            <button onClick={() => enter("signup")}>
              Get started <ArrowRight />
            </button>
            <button
              aria-label="Menu"
              className="plain mobile"
              onClick={() => set(!menu)}
            >
              <Menu />
            </button>
          </div>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div className="wrap stage">
            <div>
              <small className="eyebrow">DIGITAL SALON LOYALTY</small>
              <h1>
                Every Visit
                <br />
                <em>Counts.</em>
              </h1>
              <p>
                Collect badges with every paid haircut. Earn 5 badges and your
                next haircut is <b>free.</b>
              </p>
              <div className="actions">
                <button onClick={() => enter("signup")}>
                  Get my card <ArrowRight />
                </button>
                <button
                  className="ghost"
                  onClick={() =>
                    demo ? enter("demo") : (location.hash = "how")
                  }
                >
                  {demo ? (
                    <>
                      <Play />
                      Try demo
                    </>
                  ) : (
                    "How it works"
                  )}
                </button>
              </div>
              <div className="ownerlink">
                <Store size={17} /> Own a salon?{" "}
                <button className="plain gold" onClick={() => enter("owner")}>
                  Owner login <ArrowRight />
                </button>
              </div>
            </div>
            <div className="showcase">
              <Card />
            </div>
          </div>
        </section>
        <section className="wrap blockspace" id="how">
          <small className="eyebrow">HOW IT WORKS</small>
          <h2>
            Three steps to a <em>free haircut.</em>
          </h2>
          <div className="steps">
            {[ScanLine, Star, Gift].map((Icon, i) => (
              <article key={i}>
                <div className="flex justify-between">
                  <Icon />
                  <em>0{i + 1}</em>
                </div>
                <h3>
                  {["Scan & join", "Collect badges", "Enjoy your reward"][i]}
                </h3>
                <p>
                  {
                    [
                      "Scan the salon QR and verify your mobile number to get your personal card.",
                      "Scan your payment QR after each eligible visit. Each haircut earns one gold badge.",
                      "Show your unlocked card to your barber and redeem your free haircut.",
                    ][i]
                  }
                </p>
              </article>
            ))}
          </div>
        </section>
        <section id="benefits" className="wrap steps">
          {[Gift, Store, Users].map((Icon, i) => (
            <article id={i === 2 ? "refer" : undefined} key={i}>
              <Icon />
              <h3>
                {
                  [
                    "Your card, always handy",
                    "For salon owners",
                    "Refer & earn",
                  ][i]
                }
              </h3>
              <p>
                {
                  [
                    "Track every visit and reward in your browser. Save StampUp to your home screen for quick access.",
                    "Welcome regulars by name, save their preferred style and track repeat visits and sales.",
                    "Share your link. When a friend collects their first eligible visit, earn bonus badges under your salon’s rules.",
                  ][i]
                }
              </p>
              <button
                className="plain gold"
                onClick={() => enter(i === 1 ? "owner" : "signup")}
              >
                {i === 1 ? "Owner login" : "Get started"} <ArrowRight />
              </button>
            </article>
          ))}
        </section>
        <section id="faq" className="wrap blockspace">
          <h2>Common questions</h2>
          {[
            "Do I need to install an app?",
            "Do badges expire?",
            "What if my camera doesn’t work?",
            "Can I use a saved card?",
          ].map((q, i) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown />
              </summary>
              <p>
                {
                  [
                    "No. Use any modern mobile browser.",
                    "Badges do not expire by default. Your salon can set an expiry period for new badges.",
                    "Enter the code manually or ask the owner to record your visit directly.",
                    "Yes. The salon will check your live balance before redemption.",
                  ][i]
                }
              </p>
            </details>
          ))}
        </section>
      </main>
      <footer className="wrap">
        <Logo />
        <button className="plain" onClick={() => enter("admin")}>
          Platform admin
        </button>
      </footer>
    </>
  );
}
