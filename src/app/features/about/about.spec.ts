import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { About } from './about';
import { APP_VERSION } from './app-version';

describe('About', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [About], providers: [provideRouter([])] });
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(About);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the app name, version and description', () => {
    const text = render().textContent;
    expect(text).toContain('Listify');
    expect(text).toContain(APP_VERSION);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(render().querySelector('.about__description')?.textContent?.trim()).not.toBe('');
  });

  it('shows the author with a contact link', () => {
    const link = render().querySelector<HTMLAnchorElement>('a.about__contact');
    expect(link?.href).toContain('github.com/kubis1982');
  });

  it('links back to the shopping lists', () => {
    const back = render().querySelector<HTMLAnchorElement>('a.about__back');
    expect(back?.getAttribute('href')).toBe('/lists');
  });
});
