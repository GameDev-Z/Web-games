import '@fontsource/russo-one/cyrillic-400.css';
import '@fontsource/russo-one/latin-400.css';
import '@fontsource/nunito/cyrillic-600.css';
import '@fontsource/nunito/cyrillic-700.css';
import '@fontsource/nunito/cyrillic-800.css';
import '@fontsource/nunito/cyrillic-900.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './style.css';

const root = document.querySelector<HTMLDivElement>('#ui-root');
if (root) {
  root.innerHTML = '<div style="padding:24px;font-family:Nunito,sans-serif">СУМРАК: каркас готов</div>';
}
