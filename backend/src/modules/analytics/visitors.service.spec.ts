import { deviceOf, sourceOf, VisitorsService } from './visitors.service.js';

const own = ['unzur.net'];
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const IG = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Instagram 350.0';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';

describe('visitor sources and devices', () => {
  it('names where a visit came from', () => {
    expect(sourceOf(undefined, undefined, own)).toBe('Direct');
    expect(sourceOf('https://www.google.com/', undefined, own)).toBe('Google');
    expect(sourceOf('https://l.instagram.com/', undefined, own)).toBe('Instagram');
    expect(sourceOf('https://lm.facebook.com/l.php', undefined, own)).toBe('Facebook');
    expect(sourceOf('https://unzur.net/en/shop', undefined, own)).toBe('Direct');
    expect(sourceOf('https://blog.example.org/post', undefined, own)).toBe('blog.example.org');
    expect(sourceOf('https://www.google.com/', 'ig', own)).toBe('Instagram');
    expect(sourceOf(undefined, 'Newsletter', own)).toBe('newsletter');
  });

  it('reads device, browser and OS', () => {
    expect(deviceOf(IPHONE)).toEqual({ device: 'Mobile', browser: 'Safari', os: 'iOS' });
    expect(deviceOf(IG)).toEqual({ device: 'Mobile', browser: 'Instagram app', os: 'iOS' });
    expect(deviceOf(MAC)).toEqual({ device: 'Desktop', browser: 'Chrome', os: 'macOS' });
  });

  it('skips bots and the store team', () => {
    const visits = { create: vi.fn().mockResolvedValue({}) };
    const svc = new VisitorsService(visits as never, {} as never);
    const dto = { visitorId: 'v1234567', sessionId: 's1234567', path: '/' };
    svc.track(dto, { userAgent: 'Googlebot/2.1', isStaff: false });
    svc.track(dto, { userAgent: MAC, isStaff: true });
    expect(visits.create).not.toHaveBeenCalled();
  });
});
