package expo.modules.whatsappshare

import androidx.core.content.FileProvider

/** Dedicated subclass so this provider never collides with other FileProviders in the manifest. */
class WhatsAppShareFileProvider : FileProvider()
