import { useEffect, useState } from 'react';
import { onLang, getLang } from './lib/i18n.js';
import Splash from './Splash.jsx';
import QuickTour, { tourDone } from './components/QuickTour.jsx';
import { ensureDemoTrail } from './lib/demo.js';
import { sendWaiting } from './lib/verify.js';
import Home from './screens/Home.jsx';
import GpsTest from './screens/GpsTest.jsx';
import TrailDetails from './screens/TrailDetails.jsx';
import View3D from './screens/View3D.jsx';
import Record from './screens/Record.jsx';
import Search from './screens/Search.jsx';
import RideTo from './screens/RideTo.jsx';
import Follow from './screens/Follow.jsx';
import Inside from './screens/Inside.jsx';
import Guard from './screens/Guard.jsx';
import Account from './screens/Account.jsx';
import Safety from './screens/Safety.jsx';
import SafetyTest from './screens/SafetyTest.jsx';

// One screen at a time. `go(name, id)` opens a screen, `home()` returns to the trail list.
export default function App() {
  const [intro, setIntro] = useState(true);
  const [, setLang] = useState(getLang);              // a new language redraws every screen
  useEffect(() => onLang(setLang), []);
  useEffect(() => {                                   // walks that could not reach the server yet
    const send = () => sendWaiting().catch((e) => console.warn('walks still waiting', e.message));
    send(); window.addEventListener('online', send); return () => window.removeEventListener('online', send);
  }, []);
  return <>{intro && <Splash onDone={() => setIntro(false)} />}<Screens ready={!intro} /></>;
}

function Screens({ ready }) {
  const [tour, setTour] = useState(() => !tourDone());   // after the splash on the first start
  const [at, setAt] = useState({ name: 'home' });
  const go = (name, id, extra) => setAt({ name, id, extra });
  const home = () => setAt({ name: 'home' });
  switch (at.name) {
    case 'gps': return <GpsTest onBack={home} />;
    case 'record': return <Record back={home} done={(id) => go('trail', id)} draft={at.extra?.draft} />;
    case 'follow': return <Follow key={at.id} id={at.id} rideFirst={!!at.extra?.ride} back={() => go('trail', at.id)} arrived={(id, extra) => go('inside', id, extra)} other={(id) => go('follow', id)} />;
    case 'search': return <Search back={home} go={go} start={at.extra?.place} />;
    case 'rideto': return <RideTo place={at.extra.place} back={() => go('search', null, { place: at.extra.place })} home={home} record={() => go('record')} />;
    case 'inside': return <Inside key={at.id} id={at.id} pretend={!!at.extra?.pretend} fixes={at.extra?.fixes} back={() => go('follow', at.id)} done={(id) => go('trail', id)} />;
    case 'account': return <Account back={home} go={go} />;
    case 'safety': return <Safety back={home} />;
    case 'safetytest': return <SafetyTest key={at.id} kind={at.id} back={home} setup={() => go('safety')} />;
    case 'guard': return <Guard back={home} />;
    case 'view3d': return <View3D key={at.id} id={at.id} back={() => go('trail', at.id)} />;
    case 'trail': return <TrailDetails key={at.id} id={at.id} go={go} back={home} />;
    default: return <><Home go={go} quiet={tour} onTour={() => setTour(true)} />{ready && tour && <QuickTour onClose={() => setTour(false)} onSample={async () => go('trail', await ensureDemoTrail())} />}</>;
  }
}
