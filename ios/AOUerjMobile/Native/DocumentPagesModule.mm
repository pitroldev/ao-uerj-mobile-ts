#import <AppSpecs/AppSpecs.h>
#import <PDFKit/PDFKit.h>
#import <UIKit/UIKit.h>

/**
 * As páginas de um PDF para o JS (spec: src/specs/NativeDocumentPages.ts), como
 * o PdfPages.kt do Android, com o PDFKit. O PDF é lido da memória: nada passa
 * pelo armazenamento do aparelho.
 */
@interface DocumentPagesModule : NSObject <NativeDocumentPagesSpec>
@end

static NSString *const PagesError = @"E_DOCUMENT_PAGES";
static const CGFloat kQuality = 0.9;
/** Uns 32 MB de imagem: uma página muito comprida sai menor. */
static const CGFloat kMaxPixels = 8e6;
static const PDFDisplayBox kBox = kPDFDisplayBoxCropBox;

/** O documento; nil se não é um PDF, ou se ele pede senha. */
static PDFDocument *DocumentFrom(NSString *pdf)
{
  NSData *data = [[NSData alloc] initWithBase64EncodedString:pdf
                                                     options:NSDataBase64DecodingIgnoreUnknownCharacters];
  PDFDocument *document = data ? [[PDFDocument alloc] initWithData:data] : nil;
  return document.isLocked || document.pageCount == 0 ? nil : document;
}

/** O tamanho da página como ela aparece, já girada. */
static CGSize SizeOf(PDFPage *page)
{
  CGSize size = [page boundsForBox:kBox].size;
  return page.rotation % 180 == 0 ? size : CGSizeMake(size.height, size.width);
}

@implementation DocumentPagesModule {
  dispatch_queue_t _queue;
}

+ (NSString *)moduleName
{
  return @"DocumentPages";
}

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeDocumentPagesSpecJSI>(params);
}

- (instancetype)init
{
  if (self = [super init]) {
    _queue = dispatch_queue_create("br.uerj.ao.document-pages", DISPATCH_QUEUE_SERIAL);
  }
  return self;
}

// Uma página por vez: só uma imagem grande na memória.
- (dispatch_queue_t)methodQueue
{
  return _queue;
}

#pragma mark - Spec

- (void)sizes:(NSString *)pdf resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  PDFDocument *document = DocumentFrom(pdf);
  if (!document) {
    reject(PagesError, @"not a readable PDF", nil);
    return;
  }
  NSMutableArray<NSDictionary *> *pages = [NSMutableArray arrayWithCapacity:document.pageCount];
  for (NSUInteger index = 0; index < document.pageCount; index++) {
    CGSize size = SizeOf([document pageAtIndex:index]);
    [pages addObject:@{@"width" : @(size.width), @"height" : @(size.height)}];
  }
  NSError *error = nil;
  NSData *json = [NSJSONSerialization dataWithJSONObject:pages options:0 error:&error];
  if (!json) {
    reject(PagesError, error.localizedDescription, error);
    return;
  }
  resolve([[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding]);
}

- (void)render:(NSString *)pdf
          page:(double)page
         width:(double)width
       resolve:(RCTPromiseResolveBlock)resolve
        reject:(RCTPromiseRejectBlock)reject
{
  PDFDocument *document = DocumentFrom(pdf);
  PDFPage *sheet = page >= 0 && page < document.pageCount ? [document pageAtIndex:(NSUInteger)page] : nil;
  CGSize size = sheet ? SizeOf(sheet) : CGSizeZero;
  if (size.width <= 0 || size.height <= 0) {
    reject(PagesError, @"no such page", nil);
    return;
  }
  CGFloat scale = MIN(width / size.width, sqrt(kMaxPixels / (size.width * size.height)));
  CGSize pixels = CGSizeMake(MAX(1, round(size.width * scale)), MAX(1, round(size.height * scale)));
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat preferredFormat];
  // a largura já vem em pixels
  format.scale = 1;
  format.opaque = YES;
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:pixels format:format];
  NSData *jpeg = [renderer
      JPEGDataWithCompressionQuality:kQuality
                             actions:^(UIGraphicsImageRendererContext *context) {
                               // o papel: a página do PDF não tem fundo
                               [UIColor.whiteColor setFill];
                               [context fillRect:CGRectMake(0, 0, pixels.width, pixels.height)];
                               // o PDF conta de baixo para cima
                               CGContextRef canvas = context.CGContext;
                               CGContextTranslateCTM(canvas, 0, pixels.height);
                               CGContextScaleCTM(canvas, scale, -scale);
                               [sheet drawWithBox:kBox toContext:canvas];
                             }];
  resolve([jpeg base64EncodedStringWithOptions:0]);
}

@end
