import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { DialogProvider } from './components/common/DialogProvider';
import { SplashScreen } from './components/common/SplashScreen';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <DialogProvider>
    <App />
    <SplashScreen />
  </DialogProvider>
);
