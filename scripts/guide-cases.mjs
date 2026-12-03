// Fixed synthetic inputs for a reproducible check of the actual serving model.
// Only checked catalogue facts and exact source URLs can satisfy the answer checks.
const examples = [
  ['quest', 'skyrim-special-edition', /золотым когтем/i,
    'В Skyrim застрял в Ветреном пике. Как выставить кольца на двери с когтем?',
    [/медвед/iu, /мотыль/iu, /сову/iu]],
  ['boss', 'elden-ring', /победить Маргита/i,
    'В Elden Ring упёрся в Маргита. Как пережить прыжок с молотом?',
    [/перекат/iu, /приземлени/iu]],
  ['build', 'cyberpunk-2077', /билд нетраннера/i,
    'Как собрать нетраннера в Cyberpunk 2077? Можно вернуть очки?',
    [/интеллект/iu, /разгон|overclock/iu, /сброс/iu]],
  ['leveling', 'hades', /прокачать для первого побега/i,
    'В Hades часто гибну до первого побега. Что вкачать в зеркале и какой сувенир взять?',
    [/Неповиновение смерти|Death Defiance/iu, /ошейник|Цербер/iu]],
  ['graphics', 'cyberpunk-2077', /проседает FPS/i,
    'Cyberpunk 2077 на ПК подтормаживает. Что проверить и как понять, помогло ли?',
    [/SSD/iu, /тест производительности/iu]],
  ['beginner', 'path-of-exile', /на берегу и попасть в первый город/i,
    'Впервые запустил Path of Exile, стою на берегу. Что взять и куда идти?',
    [/камень умения/iu, /Хиллок/iu]],
];
export function guideCases(games) {
  const cases = examples.map(([category, gameId, title, message, facts]) => {
    const guides = games.find(game => game.id === gameId).guides;
    const index = guides.findIndex(guide => title.test(guide.topic));
    if (index < 0) throw new Error('В проверке отсутствует гайд ' + category);
    return {
      id: 'help-' + category, input: {message},
      check(plan, reply) {
        return {
          intent: plan.intent === 'guide' || (category === 'beginner' && plan.intent === 'overview'),
          exactGuide: plan.guide === gameId + ':' + index,
          game: reply.type === 'guide' && reply.context?.activeGameId === gameId,
          grounded: facts.every(fact => fact.test(reply.text)),
          source: reply.sources.some(source => source.url === guides[index].sourceUrl),
        };
      },
    };
  });
  return [...cases, {
    id:'help-unverified',
    input: {message:'Как победить босса Стальной Кабан в Hades после нерфа в патче 9.91?'},
    check(plan, reply) {
      return {
        intent: plan.intent === 'guide',
        abstains: plan.guide == null,
        game: reply.type === 'guide' && reply.context?.activeGameId === 'hades',
        grounded: reply.context?.progress?.hades?.unverified === true && !reply.recommendations.length,
      };
    },
  }];
}
