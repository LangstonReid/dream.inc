import './_group.css';

// Extracted unchanged from the landing page before the value section redesign.
const bullets = [
  'A record of who met whom, and why',
  'What your community wants most',
  'A map of the skills, opportunities, experience, and resources your members can offer each other',
  'A reason for members to come back',
  'Members who can point to what their membership gave them',
  'Opportunities and memories made through you, tracked from first intro to outcome',
  'A new source of value you can charge for',
];

export function Current() {
  return (
    <div className="dream-value-current">
      <div className="lp-walk" data-testid="card-walk-away">
        <div>
          <p className="lp-eyebrow">What you walk away with</p>
          <h3>Every introduction is made in your name. So is the credit.</h3>
        </div>
        <ul>{bullets.map(bullet => <li key={bullet}>{bullet}</li>)}</ul>
      </div>
    </div>
  );
}
