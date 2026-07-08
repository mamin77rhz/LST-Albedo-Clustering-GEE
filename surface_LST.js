// فراخوانی محدوده شهر تهران
var table3 = ee.FeatureCollection("projects/ee-maminrahimi77/assets/tehrancity");

// فراخوانی تصاویر Landsat 8 با فیلتر ابری و تاریخ
var L8 = ee.ImageCollection('LANDSAT/LC08/C02/T1_TOA')
    .filterBounds(table3)
    .filter(ee.Filter.lt('CLOUD_COVER', 10))
    .filterDate('2023-07-01', '2023-08-30')
    .median() // استفاده از میانه برای کاهش نویز
    .clip(table3);

print(L8, 'Landsat 8 - 2023');

// ✅ محاسبه LST (دمای سطح زمین)
var LST = L8.expression(
    "(BT / (1 + (10.8 * (BT / 14380)) * log(ε)))", {
      'BT': L8.select('B10').multiply(0.1), // دمای درخشندگی با مقیاس صحیح
      'ε': ee.Image.constant(0.98) // مقدار گسیل‌پذیری به‌صورت تصویر
    }).rename('LST');

// ✅ محاسبه Albedo (آلبدو)
var Albedo = L8.expression(
    "0.356 * B2 + 0.130 * B4 + 0.373 * B5 + 0.085 * B6 + 0.072 * B7 - 0.018", {
      'B2': L8.select('B2'),
      'B4': L8.select('B4'),
      'B5': L8.select('B5'),
      'B6': L8.select('B6'),
      'B7': L8.select('B7')
    }).rename('Albedo');

// 📌 تابع خوشه‌بندی چارکی (Quantile Classification)
function quantileClustering(image, name) {
  var quantiles = image.reduceRegion({
    reducer: ee.Reducer.percentile([0, 20, 40, 60, 80, 100]), 
    geometry: table3.geometry(), 
    scale: 30, 
    maxPixels: 1e9
  });

  var thresholds = ee.List([
    quantiles.getNumber(name + '_p0'),
    quantiles.getNumber(name + '_p20'),
    quantiles.getNumber(name + '_p40'),
    quantiles.getNumber(name + '_p60'),
    quantiles.getNumber(name + '_p80'),
    quantiles.getNumber(name + '_p100')
  ]);

  var clustered = image.expression(
    "(b >= q0 && b < q1) ? 0" +
    ":(b >= q1 && b < q2) ? 1" +
    ":(b >= q2 && b < q3) ? 2" +
    ":(b >= q3 && b < q4) ? 3" +
    ":(b >= q4 && b <= q5) ? 4" +
    ":5", {
      'b': image,
      'q0': thresholds.get(0),
      'q1': thresholds.get(1),
      'q2': thresholds.get(2),
      'q3': thresholds.get(3),
      'q4': thresholds.get(4),
      'q5': thresholds.get(5)
  }).rename(name + '_Quantile_Cluster');

  return clustered;
}

// 📌 تابع خوشه‌بندی KMeans
function kmeansClustering(image, numClusters, name) {
  var training = image.sample({
    region: table3.geometry(),
    scale: 30,
    numPixels: 1000
  });

  var clusterer = ee.Clusterer.wekaKMeans(numClusters).train(training);

  var clustered = image.cluster(clusterer).rename(name + '_KMeans_Cluster');

  return clustered;
}

// اجرای خوشه‌بندی برای LST و Albedo
var lstQuantileClustered = quantileClustering(LST, 'LST');
var albedoQuantileClustered = quantileClustering(Albedo, 'Albedo');

var lstKMeansClustered = kmeansClustering(LST, 5, 'LST');
var albedoKMeansClustered = kmeansClustering(Albedo, 5, 'Albedo');

// 📌 نمایش نقشه‌ها
Map.centerObject(table3, 10);
Map.addLayer(lstQuantileClustered.randomVisualizer(), {}, 'LST Quantile Clusters');
Map.addLayer(albedoQuantileClustered.randomVisualizer(), {}, 'Albedo Quantile Clusters');
Map.addLayer(lstKMeansClustered.randomVisualizer(), {}, 'LST KMeans Clusters');
Map.addLayer(albedoKMeansClustered.randomVisualizer(), {}, 'Albedo KMeans Clusters');

// 📌 ذخیره تصاویر در گوگل درایو
Export.image.toDrive({
  image: lstQuantileClustered,
  description: 'LST_Quantile_Clusters',
  folder: 'EarthEngine_Exports',
  scale: 30,
  region: table3.geometry(),
  fileFormat: 'GeoTIFF'
});

Export.image.toDrive({
  image: albedoQuantileClustered,
  description: 'Albedo_Quantile_Clusters',
  folder: 'EarthEngine_Exports',
  scale: 30,
  region: table3.geometry(),
  fileFormat: 'GeoTIFF'
});

Export.image.toDrive({
  image: lstKMeansClustered,
  description: 'LST_KMeans_Clusters',
  folder: 'EarthEngine_Exports',
  scale: 30,
  region: table3.geometry(),
  fileFormat: 'GeoTIFF'
});

Export.image.toDrive({
  image: albedoKMeansClustered,
  description: 'Albedo_KMeans_Clusters',
  folder: 'EarthEngine_Exports',
  scale: 30,
  region: table3.geometry(),
  fileFormat: 'GeoTIFF'
});
