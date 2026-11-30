// Фотографии из альбома, сгруппированные по главам.
(() => {
  const photos = {
    dima: [
      {"id": "dima-02", "src": "media/dima-02.webp", "thumb": "media/dima-02-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима в белой футболке"},
      {"id": "dima-03", "src": "media/dima-03.webp", "thumb": "media/dima-03-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима в чёрной кофте перед зеркалом"},
      {"id": "dima-01", "src": "media/dima-01.webp", "thumb": "media/dima-01-thumb.webp", "width": 1137, "height": 1680, "alt": "Дима перед зеркалом в спортзале"},
    ],
    dasha: [
      {"id": "dasha-01", "src": "media/dasha-01.webp", "thumb": "media/dasha-01-thumb.webp", "width": 1259, "height": 1680, "alt": "Портрет Даши с распущенными кудрями"},
      {"id": "dasha-07", "src": "media/dasha-07.webp", "thumb": "media/dasha-07-thumb.webp", "width": 771, "height": 1152, "alt": "Даша с букетом красных роз"},
      {"id": "dasha-05", "src": "media/dasha-05.webp", "thumb": "media/dasha-05-thumb.webp", "width": 1635, "height": 1680, "alt": "Даша в машине на солнце"},
      {"id": "dasha-08", "src": "media/dasha-08.webp", "thumb": "media/dasha-08-thumb.webp", "width": 1259, "height": 1680, "alt": "Даша улыбается"},
      {"id": "dasha-09", "src": "media/dasha-09.webp", "thumb": "media/dasha-09-thumb.webp", "width": 1260, "height": 1680, "alt": "Даша в светлой футболке"},
      {"id": "dasha-06", "src": "media/dasha-06.webp", "thumb": "media/dasha-06-thumb.webp", "width": 864, "height": 1184, "alt": "Портрет Даши крупным планом"},
      {"id": "dasha-03", "src": "media/dasha-03.webp", "thumb": "media/dasha-03-thumb.webp", "width": 1260, "height": 1680, "alt": "Даша в очках"},
      {"id": "dasha-02", "src": "media/dasha-02.webp", "thumb": "media/dasha-02-thumb.webp", "width": 768, "height": 1376, "alt": "Даша у окна"},
      {"id": "dasha-04", "src": "media/dasha-04.webp", "thumb": "media/dasha-04-thumb.webp", "width": 1260, "height": 1680, "alt": "Даша на улице среди городских огней"},
    ],
    nastya: [
      {"id": "nastya-01", "src": "media/nastya-01.webp", "thumb": "media/nastya-01-thumb.webp", "width": 1260, "height": 1680, "alt": "Настя в бордовом платье с кружевным воротником"},
      {"id": "nastya-05", "src": "media/nastya-05.webp", "thumb": "media/nastya-05-thumb.webp", "width": 1260, "height": 1680, "alt": "Настя с голубым букетом"},
      {"id": "nastya-06", "src": "media/nastya-06.webp", "thumb": "media/nastya-06-thumb.webp", "width": 1307, "height": 1680, "alt": "Настя с цветными прядями"},
      {"id": "nastya-04", "src": "media/nastya-04.webp", "thumb": "media/nastya-04-thumb.webp", "width": 1260, "height": 1680, "alt": "Настя играет с цветными шариками"},
      {"id": "nastya-03", "src": "media/nastya-03.webp", "thumb": "media/nastya-03-thumb.webp", "width": 756, "height": 1680, "alt": "Настя в белой футболке у окна"},
      {"id": "nastya-02", "src": "media/nastya-02.webp", "thumb": "media/nastya-02-thumb.webp", "width": 756, "height": 1680, "alt": "Настя улыбается во время видеозвонка"},
    ],
    sofia: [
      {"id": "sofia-11", "src": "media/sofia-11.webp", "thumb": "media/sofia-11-thumb.webp", "width": 1680, "height": 1666, "alt": "София протягивает маленький розовый цветок"},
      {"id": "sofia-08", "src": "media/sofia-08.webp", "thumb": "media/sofia-08-thumb.webp", "width": 1680, "height": 1260, "alt": "София наклоняется к букету розовых цветов"},
      {"id": "sofia-05", "src": "media/sofia-05.webp", "thumb": "media/sofia-05-thumb.webp", "width": 1260, "height": 1680, "alt": "София с букетом ягод"},
      {"id": "sofia-01", "src": "media/sofia-01.webp", "thumb": "media/sofia-01-thumb.webp", "width": 1260, "height": 1680, "alt": "София в бассейне с шариками"},
      {"id": "sofia-09", "src": "media/sofia-09.webp", "thumb": "media/sofia-09-thumb.webp", "width": 1260, "height": 1680, "alt": "София за столом с тарелкой"},
      {"id": "sofia-04", "src": "media/sofia-04.webp", "thumb": "media/sofia-04-thumb.webp", "width": 945, "height": 1680, "alt": "София в розовой футболке"},
      {"id": "sofia-10", "src": "media/sofia-10.webp", "thumb": "media/sofia-10-thumb.webp", "width": 1259, "height": 1680, "alt": "София смеётся в розовой шапочке"},
      {"id": "sofia-06", "src": "media/sofia-06.webp", "thumb": "media/sofia-06-thumb.webp", "width": 756, "height": 1680, "alt": "София кутается в розовый плед"},
      {"id": "sofia-02", "src": "media/sofia-02.webp", "thumb": "media/sofia-02-thumb.webp", "width": 1260, "height": 1680, "alt": "София в светлой вязаной шапке"},
      {"id": "sofia-03", "src": "media/sofia-03.webp", "thumb": "media/sofia-03-thumb.webp", "width": 1260, "height": 1680, "alt": "София в бордовой шапке смотрит вверх"},
      {"id": "sofia-07", "src": "media/sofia-07.webp", "thumb": "media/sofia-07-thumb.webp", "width": 1260, "height": 1680, "alt": "София за столиком с наклейками"},
    ],
    together: [
      {"id": "together-19", "src": "media/together-19.webp", "thumb": "media/together-19-thumb.webp", "width": 1127, "height": 1680, "alt": "Портрет Даши, Насти и Софии в объятиях"},
      {"id": "together-15", "src": "media/together-15.webp", "thumb": "media/together-15-thumb.webp", "width": 1260, "height": 1680, "alt": "Даша, София и Настя в солнечной кухне"},
      {"id": "together-13", "src": "media/together-13.webp", "thumb": "media/together-13-thumb.webp", "width": 941, "height": 1672, "alt": "Даша улыбается в сердце из Диминых рук"},
      {"id": "together-17", "src": "media/together-17.webp", "thumb": "media/together-17-thumb.webp", "width": 960, "height": 1280, "alt": "Снимок Димы и Даши в объятиях на букете розовых цветов"},
      {"id": "together-06", "src": "media/together-06.webp", "thumb": "media/together-06-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима держит Настю на плечах"},
      {"id": "together-07", "src": "media/together-07.webp", "thumb": "media/together-07-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима, Настя и София дома"},
      {"id": "together-18", "src": "media/together-18.webp", "thumb": "media/together-18-thumb.webp", "width": 1260, "height": 1680, "alt": "Настя и София играют вдвоём"},
      {"id": "together-12", "src": "media/together-12.webp", "thumb": "media/together-12-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима прижимается к ребёнку"},
      {"id": "together-11", "src": "media/together-11.webp", "thumb": "media/together-11-thumb.webp", "width": 756, "height": 1680, "alt": "Разговор по видео"},
      {"id": "together-14", "src": "media/together-14.webp", "thumb": "media/together-14-thumb.webp", "width": 1260, "height": 1680, "alt": "Даша и София дома"},
      {"id": "together-16", "src": "media/together-16.webp", "thumb": "media/together-16-thumb.webp", "width": 756, "height": 1680, "alt": "Дима и София на площадке"},
      {"id": "together-04", "src": "media/together-04.webp", "thumb": "media/together-04-thumb.webp", "width": 1260, "height": 1680, "alt": "Настя показывает, какая она сильная"},
      {"id": "together-01", "src": "media/together-01.webp", "thumb": "media/together-01-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима улыбается, а за его спиной видны поднятые руки"},
      {"id": "together-05", "src": "media/together-05.webp", "thumb": "media/together-05-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима показывает бицепсы"},
      {"id": "together-08", "src": "media/together-08.webp", "thumb": "media/together-08-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима и Настя рядом"},
      {"id": "together-09", "src": "media/together-09.webp", "thumb": "media/together-09-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима и Настя в комнате"},
      {"id": "together-10", "src": "media/together-10.webp", "thumb": "media/together-10-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима стоит спиной к камере, а Настя улыбается"},
      {"id": "together-02", "src": "media/together-02.webp", "thumb": "media/together-02-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима и поднятые руки за его спиной"},
      {"id": "together-03", "src": "media/together-02.webp", "thumb": "media/together-02-thumb.webp", "width": 1260, "height": 1680, "alt": "Дима и поднятые руки за его спиной"},
    ],
  };

  window.familyAlbumPhotos = {
    photos,
    heroPhoto: photos.together.find(({ id }) => id === 'together-15'),
  };
})();
