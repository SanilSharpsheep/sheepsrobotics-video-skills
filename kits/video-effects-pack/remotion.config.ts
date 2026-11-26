import {Config} from '@remotion/cli/config';
// If Remotion can't download its own browser, point it at an installed Chrome:
if (process.env.CHROME_PATH) Config.setBrowserExecutable(process.env.CHROME_PATH);
Config.setChromiumOpenGlRenderer('swangle');
