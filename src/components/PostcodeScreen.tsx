import { useState } from 'react';
import { looksLikePostcode } from '../lib/council';

interface Props {
  initial?: string;
  busy: boolean;
  error: string | null;
  onSubmit: (postcode: string) => void;
}

export function PostcodeScreen({ initial = '', busy, error, onSubmit }: Props) {
  const [value, setValue] = useState(initial);
  const valid = looksLikePostcode(value);

  return (
    <form
      className="screen"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) onSubmit(value);
      }}
    >
      <div>
        <h2 className="setup-h">Find your bin days</h2>
        <p className="setup-p">
          Enter your postcode once. We&rsquo;ll remember it on this device &mdash; no account, no
          sign-in.
        </p>
      </div>

      <div className="field">
        <label htmlFor="postcode">Postcode</label>
        <input
          id="postcode"
          className="input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="PA1 1AB"
          maxLength={8}
          autoComplete="postal-code"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'postcode-error' : undefined}
        />
      </div>

      {error && (
        <div className="notice notice--alert" id="postcode-error" role="alert">
          <b>{error}</b>
          Check the postcode, or try one for a neighbouring property. Only Renfrewshire addresses
          are covered.
        </div>
      )}

      <button className="btn" type="submit" disabled={!valid || busy}>
        {busy ? 'Searching…' : 'Find my address'}
      </button>

      <p className="hint">Your address is saved on this device only.</p>

      <div className="foot">
        <span>Renfrewshire only</span>
      </div>
    </form>
  );
}
