import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n.service';
import { APP_VERSION } from './app-version';

@Component({
  selector: 'app-about',
  imports: [RouterLink],
  template: `
    <div class="page about">
      <div class="page-header">
        <h1>{{ t('about.title') }}</h1>
      </div>

      <section class="about__section" [attr.aria-label]="t('about.appHeading')">
        <h2>Listify</h2>
        <p>{{ t('about.version', { version: version }) }}</p>
        <p class="about__description">{{ t('about.description') }}</p>
      </section>

      <section class="about__section" [attr.aria-label]="t('about.authorHeading')">
        <h2>{{ t('about.authorHeading') }}</h2>
        <p>{{ t('about.authorName') }}</p>
        <p>
          {{ t('about.contactIntro') }}
          <a class="about__contact" href="https://github.com/kubis1982/Listify/issues">{{
            t('about.contactLink')
          }}</a>
          ·
          <a href="https://github.com/kubis1982">{{ t('about.authorProfile') }}</a>
        </p>
      </section>

      <a class="about__back btn-outline-pill" routerLink="/lists">{{ t('about.back') }}</a>
    </div>
  `,
})
export class About {
  protected readonly t = inject(I18n).t;
  protected readonly version = APP_VERSION;
}
