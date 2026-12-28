import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BatteryCharging,
  ShieldCheck,
  Network,
  Activity
} from "lucide-react";

import Brand from "../../components/Brand";
import { checkBackend } from "../../services/api";

export default function WelcomePage() {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;

    checkBackend().then(result => {
      if (active) setOnline(result);
    });

    return () => { active = false; };
  }, []);

  return (
    <main className="welcome">
      <header className="topbar">
        <Brand />
        <div className="status">
          <span className={
            online === true ? "dot online" : "dot"
          } />
          {online === null
            ? "Checking API"
            : online
              ? "API reachable"
              : "API unavailable"}
        </div>
      </header>

      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow">
            DGCHARGE ADMINISTRATION
          </div>

          <h1>
            Powering a smarter
            <span> charging network.</span>
          </h1>

          <p>
            A centralized platform for managing EV charging
            infrastructure, operations, fleets and financial
            services.
          </p>

          <Link className="primary-button" to="/login">
            Administration Login
            <ArrowRight size={18} />
          </Link>
        </div>

        <div className="hero-visual" aria-hidden="true">
          <div className="orbit orbit-outer" />
          <div className="orbit orbit-inner" />
          <div className="charging-symbol">
            <BatteryCharging size={100} strokeWidth={1.2} />
          </div>
          <span className="visual-label">
            CONNECTED INFRASTRUCTURE
          </span>
        </div>
      </section>

      <section className="feature-grid">
        <article className="feature">
          <Network />
          <h2>Network Management</h2>
          <p>Stations, chargers, EVSEs and connectors.</p>
        </article>

        <article className="feature">
          <Activity />
          <h2>Charging Operations</h2>
          <p>Charging activity and operational monitoring.</p>
        </article>

        <article className="feature">
          <ShieldCheck />
          <h2>Secure Administration</h2>
          <p>Role-based access and financial controls.</p>
        </article>
      </section>

      <footer>
        DGCharge &middot; Administration Portal
      </footer>
    </main>
  );
}