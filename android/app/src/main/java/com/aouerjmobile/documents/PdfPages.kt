package com.aouerjmobile.documents

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt
import org.json.JSONArray
import org.json.JSONObject

/**
 * The pages of a PDF, drawn by Android's own PdfRenderer.
 *
 * It only reads from a real file, so the bytes go through one in the private cache, whose name is
 * deleted as soon as it is open: the open descriptor still reads it, and no document is left on the
 * device, not even if the app dies in the middle.
 */
object PdfPages {

  private const val JPEG_QUALITY = 90
  /** About 32 MB of bitmap: a very long page comes out smaller instead of taking all the memory. */
  private const val MAX_PIXELS = 8_000_000.0

  /** The size of each page, in points. */
  fun sizes(context: Context, pdf: String): String =
      read(context, pdf) { renderer ->
        val pages = JSONArray()
        for (index in 0 until renderer.pageCount) {
          renderer.openPage(index).use { page ->
            pages.put(JSONObject().put("width", page.width).put("height", page.height))
          }
        }
        pages.toString()
      }

  /** One page as a JPEG in base64, `width` pixels wide. */
  fun render(context: Context, pdf: String, index: Int, width: Int): String =
      read(context, pdf) { renderer ->
        renderer.openPage(index).use { page -> encode(page, width) }
      }

  private fun encode(page: PdfRenderer.Page, width: Int): String {
    val area = page.width.toDouble() * page.height
    val scale = min(width.toDouble() / page.width, sqrt(MAX_PIXELS / area))
    val bitmap =
        Bitmap.createBitmap(
            (page.width * scale).roundToInt().coerceAtLeast(1),
            (page.height * scale).roundToInt().coerceAtLeast(1),
            Bitmap.Config.ARGB_8888,
        )
    try {
      // the paper: a PDF page has no background of its own
      bitmap.eraseColor(Color.WHITE)
      // "for display" smooths the letters for one kind of screen, with colored edges that show up
      // when the page is zoomed; "for print" keeps them gray
      page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
      val jpeg = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, jpeg)
      return Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP)
    } finally {
      bitmap.recycle()
    }
  }

  private fun <T> read(context: Context, pdf: String, block: (PdfRenderer) -> T): T =
      open(context, pdf).use { file -> PdfRenderer(file).use(block) }

  private fun open(context: Context, pdf: String): ParcelFileDescriptor {
    val file = File.createTempFile("document", null, context.cacheDir)
    try {
      file.writeBytes(Base64.decode(pdf, Base64.DEFAULT))
      return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    } finally {
      file.delete()
    }
  }
}
