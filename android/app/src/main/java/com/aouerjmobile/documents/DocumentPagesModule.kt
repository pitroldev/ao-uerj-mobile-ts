package com.aouerjmobile.documents

import com.aouerjmobile.specs.NativeDocumentPagesSpec
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * The pages of a PDF for JS (spec: src/specs/NativeDocumentPages.ts). One background thread: the
 * PdfRenderer is not thread safe, and one page at a time keeps a single large bitmap in memory.
 */
class DocumentPagesModule(reactContext: ReactApplicationContext) :
    NativeDocumentPagesSpec(reactContext) {

  private val executor: ExecutorService = Executors.newSingleThreadExecutor()

  override fun sizes(pdf: String, promise: Promise) = run(promise) {
    PdfPages.sizes(reactApplicationContext, pdf)
  }

  override fun render(pdf: String, page: Double, width: Double, promise: Promise) = run(promise) {
    PdfPages.render(reactApplicationContext, pdf, page.toInt(), width.toInt())
  }

  override fun invalidate() {
    executor.shutdown()
    super.invalidate()
  }

  private fun run(promise: Promise, block: () -> String) {
    executor.execute {
      try {
        promise.resolve(block())
      } catch (error: Exception) {
        // not a PDF, or one with a password: the reader offers another app
        promise.reject(E_PAGES, error.message, error)
      } catch (error: OutOfMemoryError) {
        promise.reject(E_PAGES, error.message, error)
      }
    }
  }

  companion object {
    const val NAME = NativeDocumentPagesSpec.NAME
    private const val E_PAGES = "E_DOCUMENT_PAGES"
  }
}
