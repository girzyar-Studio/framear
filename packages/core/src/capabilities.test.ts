import { describe, expect, it } from 'vitest';
import { detectInAppBrowser } from './capabilities';

describe('detectInAppBrowser', () => {
  it('names social-app browsers', () => {
    expect(detectInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Mobile/15E148 Instagram 400.0.0')).toBe('Instagram');
    expect(detectInAppBrowser('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0]')).toBe('Facebook');
    expect(detectInAppBrowser('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 WhatsApp/2.24')).toBe('WhatsApp');
    expect(detectInAppBrowser('Mozilla/5.0 (Linux; Android 13) Line/14.0')).toBe('Line');
  });

  it('returns null for normal browsers', () => {
    expect(detectInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/18.7.9 Mobile/15E148 Safari/604.1')).toBeNull();
    expect(detectInAppBrowser('Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/157.0 Mobile Safari/537.36')).toBeNull();
  });
});
