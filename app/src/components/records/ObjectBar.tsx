import React from "react";
import { Icon } from "../ui/Icon";

/**
 * The object's own top bar (V13 object grammar): the way back by name, the
 * object's kind, and close. Back and close both return to the owning page.
 */
export function ObjectBar({ back, onBack, mode, icon, close, onClose }: { back: string; onBack: () => void; mode: string; icon: string; close: string; onClose: () => void }) {
  return (
    <div className="rc-bar">
      <button type="button" className="rc-bar-back" onClick={onBack} data-testid="object-back">
        <Icon name="arrow_back" size={18} aria-hidden className="rtl:-scale-x-100" /><span>{back}</span>
      </button>
      <span className="rc-bar-mode"><Icon name={icon} size={16} aria-hidden />{mode}</span>
      <button type="button" className="rc-icon-btn" aria-label={close} onClick={onClose} data-testid="object-close"><Icon name="close" size={20} aria-hidden /></button>
    </div>
  );
}
