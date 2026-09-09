import type { Address } from '../types';
import { splitLabel } from '../lib/council';

interface Props {
  postcode: string;
  addresses: Address[];
  busy: boolean;
  onPick: (address: Address) => void;
  onBack: () => void;
}

export function AddressScreen({ postcode, addresses, busy, onPick, onBack }: Props) {
  return (
    <div className="screen">
      <div className="addr">
        <div className="addr__text">
          <b>{postcode}</b>
          {addresses.length} {addresses.length === 1 ? 'address' : 'addresses'} found
        </div>
        <button className="linkbtn" type="button" onClick={onBack}>
          Change
        </button>
      </div>

      <h2 className="setup-h" style={{ margin: 0 }}>
        Which one is yours?
      </h2>

      <div className="picks">
        {addresses.map((address) => {
          const { name, detail } = splitLabel(address.label);
          return (
            <button
              key={address.uprn}
              className="pick"
              type="button"
              disabled={busy}
              onClick={() => onPick(address)}
            >
              {name}
              {detail && <span>{detail}</span>}
            </button>
          );
        })}
      </div>

      {busy && <div className="foot"><span>Loading calendar…</span></div>}
    </div>
  );
}
