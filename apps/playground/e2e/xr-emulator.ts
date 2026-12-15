// Test-only (6.3): Meta's WebXR emulator (IWER, MIT) with a synthetic room, so floor AR runs in Chrome on the PC.
// Built into one file by xr-emulator.vite.ts and added to a test page before its own scripts.
import { metaQuest3, XRDevice } from 'iwer';
import { SyntheticEnvironmentModule } from '@iwer/sem';

const device = new XRDevice(metaQuest3);
device.installRuntime({ forceInstall: true }); // desktop Chrome has a real (empty) navigator.xr
device.installSEM(SyntheticEnvironmentModule);
const w = window as unknown as { __xrDevice: XRDevice; __xrReady: Promise<void> };
w.__xrDevice = device;
w.__xrReady = device.sem!.loadDefaultEnvironment('sunlit_living_room');
