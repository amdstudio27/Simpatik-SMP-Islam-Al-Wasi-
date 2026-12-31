import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { DialogProvider } from './components/common/DialogProvider';
import { SplashScreen } from './components/common/SplashScreen';
import { SimpatikCalendar } from './components/common/SimpatikCalendar';
import { SimpatikSelect } from './components/common/SimpatikSelect';
import './index.css';
import './attendance-fields.css';
import './premium.css';

createRoot(document.getElementById('root')!).render(
  <DialogProvider>
    <App />
    <SplashScreen />
    <SimpatikCalendar />
    <SimpatikSelect />
  </DialogProvider>
);
