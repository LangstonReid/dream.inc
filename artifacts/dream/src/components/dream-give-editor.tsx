import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useStore } from '@/lib/store';
import { GIVE_CATEGORIES, type GiveCategory } from '@/data/types';
import { Chip } from './dream';

export function DreamGiveEditor({ which, open, onOpenChange }: { which: 'dream' | 'give'; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { state, update } = useStore();
  const [trying, setTrying] = useState(state.me.trying);
  const [help, setHelp] = useState(state.me.help);
  const [cat, setCat] = useState<GiveCategory>(state.me.giveCategory);
  const [give, setGive] = useState(state.me.giveText);

  const save = () => {
    update((s) => ({ ...s, me: which === 'dream' ? { ...s.me, trying: trying.trim(), help: help.trim() } : { ...s.me, giveCategory: cat, giveText: give.trim() } }));
    onOpenChange(false);
  };

  const valid = which === 'dream' ? trying.trim().length > 3 && help.trim().length > 3 : give.trim().length > 10;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) {
          setTrying(state.me.trying);
          setHelp(state.me.help);
          setCat(state.me.giveCategory);
          setGive(state.me.giveText);
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-[540px] rounded-[20px] border-line bg-paper p-6 sm:p-8">
        <DialogTitle className="h3">{which === 'dream' ? <>Edit your <em>Dream</em></> : <>Edit your <em>Give</em></>}</DialogTitle>
        <DialogDescription className="text-[14px] text-ink-muted">New matches use this from the next round on.</DialogDescription>
        {which === 'dream' ? (
          <div className="mt-2">
            <label className="label" htmlFor="ed-trying">Right now I'm trying to</label>
            <textarea id="ed-trying" rows={2} className="field" value={trying} onChange={(e) => setTrying(e.target.value)} data-testid="input-edit-trying" />
            <label className="label mt-4" htmlFor="ed-help">and the thing that would help most is</label>
            <textarea id="ed-help" rows={2} className="field" value={help} onChange={(e) => setHelp(e.target.value)} data-testid="input-edit-help" />
          </div>
        ) : (
          <div className="mt-2">
            <div className="flex flex-wrap gap-2">
              {GIVE_CATEGORIES.map((c) => (
                <Chip key={c} active={cat === c} onClick={() => setCat(c)}>
                  {c}
                </Chip>
              ))}
            </div>
            <label className="label mt-5" htmlFor="ed-give">What you can offer</label>
            <textarea id="ed-give" rows={3} className="field" value={give} onChange={(e) => setGive(e.target.value)} data-testid="input-edit-give" />
          </div>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <button className="btn btn-outline" onClick={() => onOpenChange(false)}>Cancel</button>
          <button className="btn btn-ink" disabled={!valid} onClick={save} data-testid="button-save-edit">Save</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
