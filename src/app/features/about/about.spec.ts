import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { About } from './about';
import { APP_VERSION, AUTHOR_NAME, ISSUES_URL } from './app-version';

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

  it('labels each section by its visible heading', () => {
    const sections = Array.from(render().querySelectorAll('section'));
    expect(sections.length).toBe(2);
    for (const section of sections) {
      expect(section.hasAttribute('aria-label')).toBe(false);
      const heading = section.querySelector('h2')!;
      expect(heading.id).not.toBe('');
      expect(section.getAttribute('aria-labelledby')).toBe(heading.id);
    }
  });

  it('opens external links in a new tab without opener access', () => {
    const links = Array.from(
      render().querySelectorAll<HTMLAnchorElement>('.about a[href^="https"]'),
    );
    expect(links.length).toBe(2);
    for (const link of links) {
      expect(link.target).toBe('_blank');
      expect(link.rel).toContain('noopener');
      expect(link.textContent).toContain('new tab');
    }
  });

  it('builds links and author name from shared constants', () => {
    const root = render();
    expect(root.querySelector<HTMLAnchorElement>('a.about__contact')?.href).toBe(ISSUES_URL);
    expect(root.textContent).toContain(AUTHOR_NAME);
  });
});
