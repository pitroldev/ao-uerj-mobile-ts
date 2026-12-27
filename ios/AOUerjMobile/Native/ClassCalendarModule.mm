#import <AppSpecs/AppSpecs.h>
#import <EventKit/EventKit.h>
#import <UIKit/UIKit.h>

/**
 * As aulas no calendário do iPhone (spec: src/specs/NativeClassCalendar.ts),
 * como o ClassCalendar.kt do Android: um calendário só do app, que ele mantém
 * igual à grade.
 *
 * O acesso é o total: com o "só adicionar", o iOS não deixa o app mexer nem no
 * que ele mesmo criou, e uma troca de sala ficaria errada no calendário. O app
 * só busca eventos no calendário dele, e só mexe nos que têm o endereço dele
 * (`ClassURL`): o que o aluno puser ali fica.
 */
@interface ClassCalendarModule : NSObject <NativeClassCalendarSpec>
@end

static NSString *const CalendarError = @"E_CLASS_CALENDAR";
static NSString *const kTitle = @"Aulas da UERJ";
/** O identificador do calendário criado; o iCloud pode trocá-lo. */
static NSString *const kIdentifierKey = @"ao.class-calendar.id";
static const NSTimeInterval kYear = 366 * 24 * 60 * 60;

/** O endereço de uma aula: abre o Início do app e diz qual aula é. */
static NSURL *ClassURL(NSString *identifier)
{
  NSURLComponents *link = [NSURLComponents componentsWithString:@"aouerj://open"];
  link.queryItems = @[
    [NSURLQueryItem queryItemWithName:@"target" value:@"home"],
    [NSURLQueryItem queryItemWithName:@"aula" value:identifier],
  ];
  return link.URL;
}

/** A aula de um evento; nil num evento que não é do app. */
static NSString *ClassIdentifier(EKEvent *event)
{
  if (![event.URL.scheme isEqualToString:@"aouerj"]) return nil;
  NSURLComponents *link = [NSURLComponents componentsWithURL:event.URL resolvingAgainstBaseURL:NO];
  for (NSURLQueryItem *item in link.queryItems)
    if ([item.name isEqualToString:@"aula"]) return item.value;
  return nil;
}

static NSDate *DateOf(NSDictionary *item, NSString *key)
{
  return [NSDate dateWithTimeIntervalSince1970:[item[key] doubleValue] / 1000];
}

/** Vazio vira nil: o Calendário não mostra a linha. */
static NSString *TextOf(NSDictionary *item, NSString *key)
{
  NSString *text = item[key];
  return text.length > 0 ? text : nil;
}

static NSString *Permission(void)
{
  switch ([EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent]) {
    case EKAuthorizationStatusNotDetermined:
      return @"denied";
    // no iOS 17 em diante, o mesmo valor do acesso total
    case EKAuthorizationStatusAuthorized:
      return @"granted";
    default:
      return @"blocked";
  }
}

@implementation ClassCalendarModule {
  dispatch_queue_t _queue;
  EKEventStore *_store;
}

+ (NSString *)moduleName
{
  return @"ClassCalendar";
}

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeClassCalendarSpecJSI>(params);
}

- (instancetype)init
{
  if (self = [super init]) {
    _queue = dispatch_queue_create("br.uerj.ao.class-calendar", DISPATCH_QUEUE_SERIAL);
  }
  return self;
}

// Numa fila só, em ordem: um período tem umas 150 aulas.
- (dispatch_queue_t)methodQueue
{
  return _queue;
}

/** Criado no primeiro uso: quem não usa o calendário não abre a base dele. */
- (EKEventStore *)store
{
  if (!_store) _store = [[EKEventStore alloc] init];
  return _store;
}

#pragma mark - Spec

- (void)permission:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve(Permission());
}

- (void)requestPermission:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_queue_t queue = _queue;
  EKEventStoreRequestAccessCompletionHandler answered = ^(BOOL granted, NSError *error) {
    dispatch_async(queue, ^{
      // O iOS responde antes de atualizar o estado (já demorou 0,6 s): nesse meio-tempo ele ainda diz
      // que ninguém respondeu, e o "Permitir" do aluno viraria uma recusa.
      for (int tries = 0; tries < 60 && [Permission() isEqualToString:@"denied"]; tries++)
        [NSThread sleepForTimeInterval:0.05];
      // aberta antes da resposta, a base não enxerga os calendários
      self->_store = nil;
      resolve(granted ? @"granted" : Permission());
    });
  };
  if (@available(iOS 17.0, *)) {
    [[self store] requestFullAccessToEventsWithCompletion:answered];
  } else {
    [[self store] requestAccessToEntityType:EKEntityTypeEvent completion:answered];
  }
}

- (void)create:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  NSError *error = nil;
  EKCalendar *calendar = [self calendar];
  // reinstalado, ou num segundo iPhone com o mesmo iCloud: segue no mesmo
  BOOL ready = calendar ? [self removeClassesFrom:calendar error:&error] : [self addCalendar:&error];
  if (ready)
    resolve(nil);
  else
    [self fail:reject error:error];
}

- (void)apply:(NSString *)changes
      resolve:(RCTPromiseResolveBlock)resolve
       reject:(RCTPromiseRejectBlock)reject
{
  NSError *error = nil;
  NSData *data = [changes dataUsingEncoding:NSUTF8StringEncoding];
  NSDictionary *json = [NSJSONSerialization JSONObjectWithData:data options:0 error:&error];
  if (![json isKindOfClass:[NSDictionary class]] || ![Permission() isEqualToString:@"granted"]) {
    [self fail:reject error:error];
    return;
  }
  EKCalendar *calendar = [self calendar];
  if (!calendar) {
    [NSUserDefaults.standardUserDefaults removeObjectForKey:kIdentifierKey];
    resolve(@NO);
    return;
  }
  if ([self apply:json to:calendar error:&error] && [[self store] commit:&error])
    resolve(@YES);
  else
    [self fail:reject error:error];
}

- (void)remove:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  // sem calendário criado, nem abre a base
  if (![NSUserDefaults.standardUserDefaults stringForKey:kIdentifierKey]) {
    resolve(nil);
    return;
  }
  NSError *error = nil;
  // sem a permissão, o identificador fica: a próxima vez tenta de novo
  if (![Permission() isEqualToString:@"granted"]) {
    [self fail:reject error:error];
    return;
  }
  EKCalendar *calendar = [self calendar];
  if (calendar) {
    BOOL removed = [self removeClassesFrom:calendar error:&error];
    // com eventos do aluno, o calendário fica
    if (removed && [self eventsIn:calendar from:[self longAgo] to:[self farAhead]].count == 0)
      removed = [[self store] removeCalendar:calendar commit:YES error:&error];
    if (!removed) {
      [self fail:reject error:error];
      return;
    }
  }
  [NSUserDefaults.standardUserDefaults removeObjectForKey:kIdentifierKey];
  resolve(nil);
}

/** Só no Android o Google Agenda esconde as aulas; aqui quem as mostra é o Calendário. */
- (void)googleCalendar:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve(@"none");
}

- (void)openGoogleCalendar:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve(@NO);
}

/** Desfaz o que não foi gravado: a próxima vez parte do que está no calendário. */
- (void)fail:(RCTPromiseRejectBlock)reject error:(NSError *)error
{
  [_store reset];
  reject(CalendarError, error.localizedDescription ?: @"The calendar did not take the classes", error);
}

#pragma mark - Calendário

/** O calendário do app: pelo identificador ou, se ele mudou, pelo nome. */
- (EKCalendar *)calendar
{
  NSUserDefaults *defaults = NSUserDefaults.standardUserDefaults;
  NSString *identifier = [defaults stringForKey:kIdentifierKey];
  EKCalendar *saved = identifier ? [[self store] calendarWithIdentifier:identifier] : nil;
  if (saved) return saved;
  for (EKCalendar *calendar in [[self store] calendarsForEntityType:EKEntityTypeEvent]) {
    if (![calendar.title isEqualToString:kTitle] || !calendar.allowsContentModifications) continue;
    [defaults setObject:calendar.calendarIdentifier forKey:kIdentifierKey];
    return calendar;
  }
  return nil;
}

/**
 * Na conta dos eventos novos do aluno; nem toda conta deixa criar calendário
 * (a do Google não deixa), e aí vale o iCloud, o iPhone ou outra.
 */
- (BOOL)addCalendar:(NSError **)error
{
  EKEventStore *store = [self store];
  NSMutableArray<NSString *> *sources = [NSMutableArray array];
  NSString *preferred = store.defaultCalendarForNewEvents.source.sourceIdentifier;
  if (preferred) [sources addObject:preferred];
  for (NSNumber *type in @[ @(EKSourceTypeCalDAV), @(EKSourceTypeLocal), @(EKSourceTypeExchange) ])
    for (EKSource *source in store.sources)
      if (source.sourceType == type.integerValue && ![sources containsObject:source.sourceIdentifier])
        [sources addObject:source.sourceIdentifier];
  for (NSString *identifier in sources) {
    EKSource *source = [store sourceWithIdentifier:identifier];
    if (!source) continue;
    EKCalendar *calendar = [EKCalendar calendarForEntityType:EKEntityTypeEvent eventStore:store];
    calendar.title = kTitle;
    // o acento do tema claro (src/themes)
    calendar.CGColor = [UIColor colorWithRed:0 green:0x48 / 255.0 blue:0x91 / 255.0 alpha:1].CGColor;
    calendar.source = source;
    if ([store saveCalendar:calendar commit:YES error:error]) {
      [NSUserDefaults.standardUserDefaults setObject:calendar.calendarIdentifier forKey:kIdentifierKey];
      return YES;
    }
    // esquece o recusado, que travaria a próxima gravação
    [store reset];
  }
  return NO;
}

#pragma mark - Aulas

- (NSDate *)longAgo
{
  return [NSDate dateWithTimeIntervalSinceNow:-kYear];
}

- (NSDate *)farAhead
{
  return [NSDate dateWithTimeIntervalSinceNow:2 * kYear];
}

- (NSArray<EKEvent *> *)eventsIn:(EKCalendar *)calendar from:(NSDate *)from to:(NSDate *)to
{
  NSPredicate *dates = [[self store] predicateForEventsWithStartDate:from
                                                             endDate:to
                                                           calendars:@[ calendar ]];
  return [[self store] eventsMatchingPredicate:dates] ?: @[];
}

- (BOOL)removeClassesFrom:(EKCalendar *)calendar error:(NSError **)error
{
  for (EKEvent *event in [self eventsIn:calendar from:[self longAgo] to:[self farAhead]]) {
    if (!ClassIdentifier(event)) continue;
    if (![[self store] removeEvent:event span:EKSpanThisEvent commit:NO error:error]) return NO;
  }
  return [[self store] commit:error];
}

- (BOOL)apply:(NSDictionary *)changes to:(EKCalendar *)calendar error:(NSError **)error
{
  NSArray<NSDictionary *> *added = changes[@"add"];
  NSArray<NSDictionary *> *updated = changes[@"update"];
  NSArray<NSDictionary *> *removed = changes[@"remove"];

  // as aulas que já estão no calendário, só nos dias que mudam
  NSDate *from = nil;
  NSDate *to = nil;
  for (NSArray<NSDictionary *> *items in @[ added, updated, removed ])
    for (NSDictionary *item in items) {
      NSDate *start = DateOf(item, @"start");
      NSDate *end = DateOf(item, @"end");
      from = from ? [from earlierDate:start] : start;
      to = to ? [to laterDate:end] : end;
    }
  if (!from) return YES;
  NSMutableDictionary<NSString *, EKEvent *> *present = [NSMutableDictionary dictionary];
  for (EKEvent *event in [self eventsIn:calendar from:from to:to]) {
    NSString *identifier = ClassIdentifier(event);
    if (identifier) present[identifier] = event;
  }

  EKEventStore *store = [self store];
  for (NSDictionary *item in removed) {
    EKEvent *event = present[item[@"id"]];
    if (event && ![store removeEvent:event span:EKSpanThisEvent commit:NO error:error]) return NO;
  }
  // a que o aluno apagou no calendário continua apagada
  for (NSDictionary *item in updated) {
    EKEvent *event = present[item[@"id"]];
    if (event && ![self save:item as:event error:error]) return NO;
  }
  // as mesmas mudanças podem chegar duas vezes (o app fechou antes de anotar)
  for (NSDictionary *item in added) {
    EKEvent *event = present[item[@"id"]];
    if (!event) {
      event = [EKEvent eventWithEventStore:store];
      event.calendar = calendar;
      event.URL = ClassURL(item[@"id"]);
    }
    if (![self save:item as:event error:error]) return NO;
  }
  return YES;
}

- (BOOL)save:(NSDictionary *)item as:(EKEvent *)event error:(NSError **)error
{
  event.title = item[@"title"];
  event.location = TextOf(item, @"location");
  event.notes = TextOf(item, @"notes");
  event.timeZone = [NSTimeZone timeZoneWithName:@"America/Sao_Paulo"];
  event.startDate = DateOf(item, @"start");
  event.endDate = DateOf(item, @"end");
  return [[self store] saveEvent:event span:EKSpanThisEvent commit:NO error:error];
}

@end
