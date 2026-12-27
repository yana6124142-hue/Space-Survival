import {createRoot} from 'react-dom/client';
import App from './ui/App';
import './index.css';
import './ui/interface.css';
import './ui/frontier.css';
import './ui/ink.css';
import './ui/combat-hud.css';
createRoot(document.getElementById('root')!).render(<App/>);