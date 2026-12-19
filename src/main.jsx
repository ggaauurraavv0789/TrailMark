import { createRoot } from 'react-dom/client';
import '@fontsource-variable/schibsted-grotesk';
import '@fontsource-variable/montserrat';
import './styles.css';
import './lib/theme.js';
import App from './App.jsx';
createRoot(document.getElementById('root')).render(<App />);
