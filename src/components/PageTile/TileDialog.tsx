// A pop-up over the signed-in pages. Escape or a click on the dimmed
// background cancels it. Styles are in pageTile.css.

import { ReactNode, useEffect } from 'react';
import './pageTile.css';

const TileDialog = (props: {
  title: string;
  onCancel: () => void;
  children: ReactNode;
}) => {
  const { onCancel } = props;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      className="tileDialogBackdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        className="tileDialog"
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
      >
        <p className="tileDialogTitle">{props.title}</p>
        {props.children}
      </div>
    </div>
  );
};

export default TileDialog;
