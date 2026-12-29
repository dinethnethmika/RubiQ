export const faces = ['Front', 'Right', 'Back', 'Left', 'Top', 'Bottom'];

export const colors = {
  W: { name: 'White', hex: '#d0dce4' },
  Y: { name: 'Yellow', hex: '#f1e203' },
  R: { name: 'Red', hex: '#fc163f' },
  O: { name: 'Orange', hex: '#fd9646' },
  B: { name: 'Blue', hex: '#0799e6' },
  G: { name: 'Green', hex: '#6ae787' },
};

export async function request(path, payload, signal) {
  const timeout = AbortSignal.timeout(path === 'solve' ? 110000 : 6000);
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error('Check that the backend is running, then try again.');
  const data = await response.json();
  if (data.status === 'error') throw new Error(data.message);
  return data;
}

export function errorMessage(error) {
  if (error.name === 'TimeoutError') return 'The server took too long. Please retry.';
  if (error instanceof TypeError) return 'Could not reach the backend. Check your connection.';
  return error.message;
}
