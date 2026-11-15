import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Avatar, Cascade, Chip, EventMark, Page, eventStyle } from '@/components/dream';
import { useStore } from '@/lib/store';
import { eventPeople, firstName, getEvent, getEvents } from '@/lib/selectors';
import { giveTemplates } from '@/data/content';
import { buildReason } from '@/data/matches';
import { ME_ID, composeDream } from '@/data/people';
import type { GiveCategory, Person } from '@/data/types';
import { cn } from '@/lib/utils';

const STOP = new Set(['the', 'and', 'to', 'a', 'my', 'i', 'of', 'for', 'in', 'is', 'that', 'it', 'who', 'with', 'an', 'on', 'or', 'me', 'most', 'would', 'help', 'thing', 'trying', 'someone', 'their', 'our', 'we', 'be', 'at']);

function words(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
}

function bestFits(pool: Person[], dream: string, n: number): Person[] {
  const mine = new Set(words(dream));
  return [...pool]
    .map((p) => ({ p, s: words(p.give + ' ' + p.giveShort).filter((w) => mine.has(w)).length + (p.id.charCodeAt(3) % 3) * 0.1 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.p);
}

export default function Onboard() {
  const { state, update } = useStore();
  const nav = useNavigate();
  const event = getEvent(state, state.inviteEventId ?? undefined) ?? getEvents(state)[0];
  const hostFirst = firstName(event.host);
  const [step, setStep] = useState(0);
  const [name, setName] = useState(state.me.onboarded && state.inviteEventId ? state.me.name : '');
  const [bio, setBio] = useState('');
  const [trying, setTrying] = useState('');
  const [help, setHelp] = useState('');
  const [cat, setCat] = useState<GiveCategory | null>(null);
  const [ga, setGa] = useState('');
  const [gb, setGb] = useState('');
  const [phone, setPhone] = useState('');
  const [done, setDone] = useState(false);

  const dream = composeDream(trying || 'meet the right people', help || 'one good introduction');
  const pool = useMemo(() => eventPeople(event.id).filter((p) => p.status === 'network' && p.id !== ME_ID), [event.id]);
  const fits = useMemo(() => bestFits(pool, dream, 3), [pool, dream]);

  const t = cat ? giveTemplates[cat] : null;
  const giveText = t ? `${t.a} ${ga.trim()} ${t.b} ${gb.trim()}${t.end}` : '';

  const canNext = [name.trim().length > 1 && bio.trim().length > 3, trying.trim().length > 3 && help.trim().length > 3, !!cat && ga.trim().length > 2 && gb.trim().length > 2, true, true][step];

  const finish = (withPhone: boolean) => {
    update((s) => ({
      ...s,
      role: 'attendee',
      joinedEvents: Array.from(new Set([...s.joinedEvents, event.id])),
      me: {
        ...s.me,
        name: name.trim(),
        bio: bio.trim(),
        trying: trying.trim(),
        help: help.trim(),
        giveCategory: cat ?? 'Advice',
        giveText,
        phone: withPhone ? phone : s.me.phone,
        onboarded: true,
      },
    }));
    setDone(true);
  };

  const cats = event.giveCategories;

  if (done) {
    return (
      <div style={eventStyle(event.accent)} className="min-h-[100dvh] bg-paper">
        <div className="mx-auto w-full max-w-[720px] px-6 py-12 sm:py-20">
          <Page>
            <p className="eyebrow">{event.name}</p>
            <h1 className="h1 mt-4">
              Three people here are <em>ready</em> for you.
            </h1>
            <p className="mt-4 text-[17px] text-ink-muted">Each one can help with what you wrote. {hostFirst} has been told you are in.</p>
          </Page>
          <div className="mt-10 flex flex-col gap-4">
            {fits.map((p, i) => (
              <Cascade key={p.id} index={i}>
                <div className="card p-5 sm:p-6">
                  <div className="flex items-center gap-3">
                    <Avatar name={p.name} size={44} />
                    <div>
                      <p className="person-name">{p.name}</p>
                      <p className="text-[14px] text-ink-muted">{p.bio}</p>
                    </div>
                  </div>
                  <p className="mt-4 rounded-xl bg-paper-2 px-3.5 py-2.5 text-[14px]">
                    <span className="font-medium text-ink">For:</span> {buildReason({ dreamShort: trying.trim() || 'what you are working on' }, p)}
                  </p>
                  <p className="eyebrow mt-4">Their give</p>
                  <p className="mt-1 text-[15px] text-ink-2">{p.give}</p>
                </div>
              </Cascade>
            ))}
          </div>
          <Cascade index={3} className="mt-10 flex flex-col gap-3 sm:flex-row">
            <button className="btn btn-accent" onClick={() => nav('/matches')} data-testid="button-see-matches">See all my matches</button>
            <button className="btn btn-outline" onClick={() => nav('/home')} data-testid="button-go-home">Go to my home</button>
          </Cascade>
        </div>
      </div>
    );
  }

  return (
    <div style={eventStyle(event.accent)} className="flex min-h-[100dvh] flex-col bg-paper">
      <header className="mx-auto flex w-full max-w-[640px] items-center justify-between px-6 pt-6">
        <div className="flex items-center gap-3">
          <EventMark event={event} size={36} />
          <span className="text-[14px] font-medium text-ink">{event.name}</span>
        </div>
        <div className="flex items-center gap-2" aria-label={`Step ${step + 1} of 5`}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={cn('h-2 w-2 rounded-full transition-colors', i === step ? 'bg-ink' : i < step ? 'bg-ink-muted' : 'bg-line')} />
          ))}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col px-6 pb-40 pt-10 sm:pt-16">
        <Page key={step}>
          <p className="eyebrow">Step {step + 1} of 5</p>

          {step === 0 && (
            <div>
              <h1 className="h2 mt-4">
                First, <em>who</em> is taking this seat?
              </h1>
              <label htmlFor="ob-name" className="label mt-10">Your name</label>
              <input id="ob-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Maya Okafor" autoComplete="name" data-testid="input-name" />
              <label htmlFor="ob-bio" className="label mt-6">One line about you</label>
              <input id="ob-bio" className="field" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Building a scheduling tool for dental offices." maxLength={90} data-testid="input-bio" />
              <p className="caption mt-2">Other {event.attendeeLabel} see this under your name. {90 - bio.length} characters left.</p>
            </div>
          )}

          {step === 1 && (
            <div>
              <h1 className="h2 mt-4">
                Your <em>Dream.</em>
              </h1>
              <p className="mt-3 text-[16px] text-ink-muted">What you want right now. Be specific. Specific gets answered.</p>
              <div className="mt-10 text-[20px] leading-[1.6] text-ink">
                <label htmlFor="ob-trying">Right now I'm trying to</label>
                <textarea id="ob-trying" rows={2} className="field mt-2 text-[17px]" value={trying} onChange={(e) => setTrying(e.target.value)} placeholder="get my first 10 paying customers for a dental scheduling tool" data-testid="input-trying" />
                <label htmlFor="ob-help" className="mt-5 block">and the thing that would help most is</label>
                <textarea id="ob-help" rows={2} className="field mt-2 text-[17px]" value={help} onChange={(e) => setHelp(e.target.value)} placeholder="an intro to someone who runs a dental practice" data-testid="input-help" />
              </div>
              <p className="eyebrow mt-8">What others at {event.name} wrote</p>
              <div className="mt-3 flex flex-col gap-2">
                {event.dreamExamples.map((ex, i) => (
                  <Chip key={i} className="justify-start py-3" active={trying === ex.trying} onClick={() => { setTrying(ex.trying); setHelp(ex.help); }} testId={`chip-dream-example-${i}`}>
                    {ex.trying}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h1 className="h2 mt-4">
                Your <em>Give.</em>
              </h1>
              <p className="mt-3 text-[16px] text-ink-muted">What you can offer someone else in this room. Pick the kind first.</p>
              <div className="mt-8 flex flex-wrap gap-2" role="radiogroup" aria-label="Give category">
                {cats.map((c) => (
                  <Chip key={c} active={cat === c} onClick={() => setCat(c)} testId={`chip-give-${c.toLowerCase()}`}>
                    {c}
                  </Chip>
                ))}
              </div>
              {t && (
                <div className="mt-10 text-[20px] leading-[1.6] text-ink">
                  <label htmlFor="ob-ga">{t.a}</label>
                  <textarea id="ob-ga" rows={2} className="field mt-2 text-[17px]" value={ga} onChange={(e) => setGa(e.target.value)} placeholder={t.pa} data-testid="input-give-a" />
                  <label htmlFor="ob-gb" className="mt-5 block">{t.b}</label>
                  <textarea id="ob-gb" rows={2} className="field mt-2 text-[17px]" value={gb} onChange={(e) => setGb(e.target.value)} placeholder={t.pb} data-testid="input-give-b" />
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div>
              <h1 className="h2 mt-4">
                Here's who's already <em>in the room.</em>
              </h1>
              <p className="mt-3 text-[16px] text-ink-muted">Names show up once you finish. This is what they can offer you.</p>
              <div className="mt-10 flex flex-col gap-3">
                {fits.map((p, i) => (
                  <div key={p.id} className="card p-5" data-testid={`card-veiled-${i}`}>
                    <div className="flex items-center gap-3">
                      <span className="h-10 w-10 rounded-full border border-dashed border-line-strong bg-paper-3" aria-hidden />
                      <div>
                        <p className="text-[14px] font-medium text-ink">Someone in this room can help with that</p>
                        <p className="caption">{p.giveCategory}</p>
                      </div>
                    </div>
                    <p className="mt-4 text-[15px] text-ink-2">{p.give}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h1 className="h2 mt-4">
                One favor for <em>{hostFirst}.</em>
              </h1>
              <div className="card mt-8 p-5">
                <p className="text-[16px] text-ink-2">
                  "Introductions go out by text so nobody misses one in their inbox. Could you add your number?"
                </p>
                <p className="caption mt-2">{event.host}, your host</p>
              </div>
              <label htmlFor="ob-phone" className="label mt-8">Mobile number</label>
              <input id="ob-phone" type="tel" inputMode="tel" autoComplete="tel" className="field" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(617) 555 0143" data-testid="input-phone" />
              <p className="caption mt-2">Used only for introductions from this event. Reply STOP any time.</p>
            </div>
          )}
        </Page>
      </main>

      <footer className="fixed inset-x-0 bottom-0 border-t border-line bg-paper">
        <div className="mx-auto flex w-full max-w-[640px] items-center gap-3 px-6 py-4">
          {step > 0 ? (
            <button className="icon-btn" aria-label="Back" onClick={() => setStep((s) => s - 1)} data-testid="button-back">
              <ArrowLeft size={18} />
            </button>
          ) : (
            <span className="w-11" />
          )}
          <div className="flex-1" />
          {step === 4 && (
            <button className="btn btn-ghost" onClick={() => finish(false)} data-testid="button-skip-phone">Skip</button>
          )}
          <button
            className="btn btn-accent min-w-[140px]"
            disabled={!canNext || (step === 4 && phone.replace(/\D/g, '').length < 10)}
            onClick={() => (step === 4 ? finish(true) : setStep((s) => s + 1))}
            data-testid="button-next"
          >
            {step === 3 ? 'Almost there' : step === 4 ? 'Add my number' : 'Continue'}
          </button>
        </div>
      </footer>
    </div>
  );
}
