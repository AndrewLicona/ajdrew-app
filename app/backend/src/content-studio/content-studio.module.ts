import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ContentStudioService } from './content-studio.service';
import { ContentStudioController } from './content-studio.controller';
import { TemplateRenderer } from './templates/template-renderer.service';
import { SocialTextBuilder } from './text-builder.service';
import { ScheduledPublicationsCron } from './scheduled-publications.cron';

import { MediaModule } from '../media/media.module';
import { DesktopFacebookController } from './desktop-facebook.controller';
import { DesktopFacebookService } from './desktop-facebook.service';
import { DesktopYoutubeController } from './desktop-youtube.controller';

@Module({
  imports: [PrismaModule, MediaModule],
  controllers: [ContentStudioController, DesktopFacebookController, DesktopYoutubeController],
  providers: [
    ContentStudioService,
    TemplateRenderer,
    SocialTextBuilder,
    ScheduledPublicationsCron,
    DesktopFacebookService,
  ],
  exports: [ContentStudioService, TemplateRenderer, SocialTextBuilder],
})
export class ContentStudioModule {}