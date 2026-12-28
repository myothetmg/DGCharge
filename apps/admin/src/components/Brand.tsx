import { Zap } from "lucide-react";

export default function Brand() {
  return (
    <div className="brand">
      <div className="brand-icon">
        <Zap size={25} fill="currentColor" />
      </div>
      <div>
        <strong>DGCharge</strong>
        <span>EV CHARGING NETWORK</span>
      </div>
    </div>
  );
}