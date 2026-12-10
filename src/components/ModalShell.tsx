import { useEffect, useState, type ReactNode } from 'react';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  panelClassName?: string;
  backdropClassName?: string;
}

/**
 * Animated modal shell with soft translucent frosted backdrop and smooth
 * spring-eased enter/exit transitions (220ms exit unmount window).
 */
export function ModalShell({
  open,
  onClose,
  children,
  panelClassName = 'max-w-4xl max-h-[92vh]',
  backdropClassName = 'no-print p-3 sm:p-5'
}: ModalShellProps) {
  const [exiting, setExiting] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  const [entered, setEntered] = useState(false);

  // Track open -> closed transition during render without synchronous setState in effect
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setExiting(false);
      setEntered(false);
    } else {
      setExiting(true);
      setEntered(false);
    }
  }

  useEffect(() => {
    if (open) {
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setEntered(true);
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }
    if (exiting) {
      const timer = setTimeout(() => {
        setExiting(false);
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [open, exiting]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open && !exiting) return null;

  const visible = open && entered;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center transition-all duration-200 ease-out ${backdropClassName} ${
        visible ? 'bg-[#060A10]/42 backdrop-blur-md opacity-100' : 'bg-[#060A10]/0 backdrop-blur-none opacity-0'
      }`}
    >
      <div
        style={{
          transitionTimingFunction: visible
            ? 'cubic-bezier(0.16, 1, 0.3, 1)'
            : 'cubic-bezier(0.4, 0, 1, 1)'
        }}
        className={`glass-panel rounded-2xl w-full border border-white/16 overflow-hidden flex flex-col shadow-[0_24px_80px_rgba(0,0,0,0.6)] transition-all duration-220 ${panelClassName} ${
          visible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-[0.96] translate-y-3'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
