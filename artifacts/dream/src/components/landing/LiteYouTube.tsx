import { useState } from 'react';
import { landingEvent } from '@/lib/landing-analytics';
import { FOUNDERS, VIDEO } from '@/content/landing';

/** Click-only YouTube (spec 6.8, 7.6). No iframe exists until the button is pressed. */
export function LiteYouTube() {
  const [on, setOn] = useState(false);
  return (
    <div className="lp-video" data-testid="video-founders" data-loaded={on}>
      {on ? (
        <iframe
          src={VIDEO.embed(FOUNDERS.videoId)}
          title={VIDEO.title}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          data-testid="iframe-founder-video"
        />
      ) : (
        <button
          type="button"
          className="lp-video__poster"
          aria-label={VIDEO.playLabel}
          onClick={() => { setOn(true); landingEvent('video_play'); }}
          data-testid="button-play-founder-video"
        >
          <span className="lp-video__thumb" data-testid="placeholder-founder-video">{FOUNDERS.thumbnailPlaceholder}</span>
          <span className="lp-video__names" aria-hidden="true">
            {FOUNDERS.people.map((p) => <span key={p.name}>{p.name}</span>)}
          </span>
          <span className="lp-video__play" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
          </span>
          <span className="lp-video__note" aria-hidden="true">{VIDEO.posterNote}</span>
        </button>
      )}
    </div>
  );
}
