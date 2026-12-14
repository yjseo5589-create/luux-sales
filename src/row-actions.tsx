import {dismissSheet} from './glass';
import {useId, useRef, useState, type ReactNode} from 'react';
import {Ellipsis, Pencil, Trash2, X} from 'lucide-react';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';

type Actions = {
  name: string;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  children?: ReactNode;
};

// A native dialog keeps focus and the Escape key together, even inside a folding list.
export default function RowActions({name, busy, children, onEdit, onDelete}: Actions) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  async function choose(action?: () => void) {
    if(await dismissSheet(dialog.current))action?.();
  }
  return (
    <>
      <HStack className="row-commands" vAlign="center" gap={1}>
        <button type="button" className="icon-btn" disabled={busy} aria-label={name + ' 수정'} onClick={onEdit}><Pencil size={16}/></button>
        <button type="button" className="icon-btn delete-action" disabled={busy} aria-label={name + ' 삭제'} onClick={onDelete}><Trash2 size={16}/></button>
      </HStack>
      <button type="button" className="icon-btn row-more" aria-label={name + ' 더보기'} disabled={busy}
        aria-haspopup="dialog" aria-expanded={open} onClick={() => {dialog.current?.showModal(); setOpen(true)}}>
        <Ellipsis size={21}/>
      </button>
      <dialog ref={dialog} className="action-sheet" aria-labelledby={id} onClose={() => setOpen(false)}
        onCancel={e=>{e.preventDefault();void choose()}}
        onClick={e => { if (e.target === dialog.current) void choose() }}>
        <VStack as="section" gap={3}>
          <HStack as="header" hAlign="between" vAlign="center" gap={2}>
            <h2 id={id}>{name}</h2>
            <button type="button" className="icon-btn" aria-label="닫기" onClick={() => choose()}><X size={20}/></button>
          </HStack>
          {open && children}
          <footer>
            <button type="button" disabled={busy} onClick={() => choose(onEdit)}><Pencil size={18}/>수정</button>
            <button type="button" disabled={busy} onClick={() => choose(onDelete)}><Trash2 size={18}/>삭제</button>
          </footer>
        </VStack>
      </dialog>
    </>
  );
}
