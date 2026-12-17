import { useState } from 'react';
import GpsTest from './screens/GpsTest.jsx';

// Start screen. Other screens are added here as they are built (see ARCHITECTURE.md, "Screens").
export default function App() {
  const [screen, setScreen] = useState('home');
  if (screen === 'gps') return <GpsTest onBack={() => setScreen('home')} />;
  return (
    <main className="start">
      <img src="./icon.svg" alt="" width="72" />
      <h1>TRAILMARK</h1>
      <p>Only the first rider should ever get lost.</p>
      <button className="big go" onClick={() => setScreen('gps')}>GPS test</button>
      <p className="muted small">Walk one route 5 times to see how well GPS works there.</p>
    </main>
  );
}
