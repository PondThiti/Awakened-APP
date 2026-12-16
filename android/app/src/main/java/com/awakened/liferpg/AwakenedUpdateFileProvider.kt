package com.awakened.liferpg

import androidx.core.content.FileProvider

/**
 * Dedicated FileProvider subclass scoped strictly to cache/updates/ so it never
 * collides with Expo's FileSystemFileProvider, ImagePickerFileProvider, or SharingFileProvider.
 */
class AwakenedUpdateFileProvider : FileProvider()
