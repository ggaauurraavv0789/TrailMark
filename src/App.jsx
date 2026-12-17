import { useState } from 'react';
import Home from './screens/Home.jsx';
import GpsTest from './screens/GpsTest.jsx';
import TrailDetails from './screens/TrailDetails.jsx';
import Record from './screens/Record.jsx';
import Follow from './screens/Follow.jsx';
import Inside from './screens/Inside.jsx';

// One screen at a time. `go(name, id)` opens a screen, `home()` returns to the trail list.
export default function App() {
  const [at, setAt] = useState({ name: 'home' });
  const go = (name, id) => setAt({ name, id });
  const home = () => setAt({ name: 'home' });
  switch (at.name) {
    case 'gps': return <GpsTest onBack={home} />;
    case 'record': return <Record back={home} done={(id) => go('trail', id)} />;
    case 'follow': return <Follow key={at.id} id={at.id} back={() => go('trail', at.id)} arrived={(id) => go('inside', id)} other={(id) => go('follow', id)} />;
    case 'inside': return <Inside key={at.id} id={at.id} back={() => go('follow', at.id)} done={(id) => go('trail', id)} />;
    case 'trail': return <TrailDetails key={at.id} id={at.id} go={go} back={home} />;
    default: return <Home go={go} />;
  }
}
