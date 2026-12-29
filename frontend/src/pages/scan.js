export const faces = ['Front', 'Right', 'Back', 'Left', 'Top', 'Bottom'];

export const colors = {
  W: { name: 'White', hex: '#d0dce4' },
  Y: { name: 'Yellow', hex: '#f1e203' },
  R: { name: 'Red', hex: '#fc163f' },
  O: { name: 'Orange', hex: '#fd9646' },
  B: { name: 'Blue', hex: '#0799e6' },
  G: { name: 'Green', hex: '#6ae787' },
};

const timeouts = { scan: 15000, review: 75000, validate: 75000, solve: 110000 };

export async function request(path, payload, signal) {
  const timeout = AbortSignal.timeout(timeouts[path] ?? 15000);
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error('RubiQ couldn’t process this request. Please try again.');
  const data = await response.json();
  if (data.status === 'error') throw new Error(data.message);
  return data;
}

export function errorMessage(error) {
  if (error.name === 'TimeoutError') return 'RubiQ is taking longer than usual. Please try again.';
  if (error instanceof TypeError) return 'Could not reach RubiQ. Check your connection.';
  return error.message;
}
