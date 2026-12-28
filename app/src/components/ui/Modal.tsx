import React, { useId } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Icon } from "./Icon";
import "./dialog.css";
import { useLanguage } from "../../context/LanguageContext";

import { useDialog } from "../../hooks/useDialog";

/** Centered modal dialog with backdrop, focus trap, and focus restore (WCAG 2.4.3). */
export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxWidth?: string;
  /** Accepted so a caller can swap Modal for Sheet without editing props;
   *  the centred modal already frosts its backdrop (backdrop-blur-sm). */
  scrimBlur?: boolean;
}) {
  const { ref: dialogRef, requestClose, onBackdropClick } = useDialog({ open, onClose });
  const titleId = useId();
  const { t } = useLanguage();

  // Render to document.body so the fixed overlay is positioned against the
  // viewport, not against a transformed ancestor (the page's motion.div applies
  // a CSS transform, which would otherwise clip/offset a `position: fixed` child).
  // The `arbor-app` class keeps the design tokens + focus-ring rules in scope
  // even though the portal escapes the app root.
  // The scope sits on a wrapper with no box (as in Sheet): on the scrim itself
  // .arbor-app's own ground painted over the dimmed page.
  return createPortal(
    <div className="arbor-app" style={{ display: "contents" }}>
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onBackdropClick}
          data-arbor-dialog-layer
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={`dialog-card w-full ${maxWidth} max-h-[90vh] overflow-y-auto`}
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dialog-head gap-3">
              {title && <h3 id={titleId} className="dialog-title min-w-0 flex-1 break-words">{title}</h3>}
              <button
                onClick={requestClose}
                className="dialog-close touch-target shrink-0"
                style={{ minWidth: "var(--touch-min)", minHeight: "var(--touch-min)" }}
                aria-label={t("aria.close")}
              >
                <Icon name="close" size={22} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </div>,
    document.body
  );
}

export default Modal;
