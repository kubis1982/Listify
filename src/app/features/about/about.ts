import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n.service';
import { APP_VERSION, AUTHOR_NAME, AUTHOR_URL, ISSUES_URL } from './app-version';

@Component({
  selector: 'app-about',
  imports: [RouterLink],
  template: `
    <div class="page about">
      <div class="page-header">
        <h1>{{ t('about.title') }}</h1>
      </div>

      <section class="about__section" aria-labelledby="about-app-heading">
        <h2 id="about-app-heading">Listify</h2>
        <p>{{ t('about.version', { version: version }) }}</p>
        <p class="about__description">{{ t('about.description') }}</p>
      </section>

      <section class="about__section" aria-labelledby="about-author-heading">
        <h2 id="about-author-heading">{{ t('about.authorHeading') }}</h2>
        <p>{{ t('about.authorName', { name: authorName }) }}</p>
        <p>
          {{ t('about.contactIntro') }}
          <a class="about__contact" [href]="issuesUrl" target="_blank" rel="noopener"
            >{{ t('about.contactLink') }}
            <span class="about__new-tab">{{ t('about.newTab') }}</span></a
          >
          ·
          <a [href]="authorUrl" target="_blank" rel="noopener"
            >{{ t('about.authorProfile') }}
            <span class="about__new-tab">{{ t('about.newTab') }}</span></a
          >
        </p>
      </section>

      <a class="about__back btn-outline-pill" routerLink="/lists">{{ t('about.back') }}</a>
    </div>
  `,
})
export class About {
  protected readonly t = inject(I18n).t;
  protected readonly version = APP_VERSION;
  protected readonly authorName = AUTHOR_NAME;
  protected readonly authorUrl = AUTHOR_URL;
  protected readonly issuesUrl = ISSUES_URL;
}
