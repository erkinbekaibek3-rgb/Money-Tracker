// AI training worker: trains a small tfjs model off the main thread
// Loads TensorFlow.js inside the worker using importScripts
try{
  importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.9.0/dist/tf.min.js');
}catch(e){ /* importScripts may fail if blocked; we'll notify main thread when used */ }

self.onmessage = async function(e){
  const data = e.data || {};
  const series = Array.isArray(data.series) ? data.series.map(v=>Number(v)||0) : [];
  if (!series || series.length < 1){ self.postMessage({ status: 'error', message: 'No series provided' }); return; }
  if (typeof tf === 'undefined'){
    self.postMessage({ status: 'error', message: 'tf not available in worker' }); return;
  }
  try{
    const n = series.length;
    const xsArr = series.map((_,i)=>[i]);
    const ysArr = series.map(v=>[v]);
    const xs = tf.tensor2d(xsArr, [n,1]);
    const ys = tf.tensor2d(ysArr, [n,1]);
    const model = tf.sequential();
    model.add(tf.layers.dense({units:8,inputShape:[1],activation:'relu'}));
    model.add(tf.layers.dense({units:1}));
    model.compile({optimizer:tf.train.adam(0.01),loss:'meanSquaredError'});
    // train with modest epochs
    // Provide onEpochEnd callback to report progress
    const totalEpochs = 100;
    await model.fit(xs, ys, { epochs: totalEpochs, batchSize: Math.min(16, n), verbose: 0, callbacks: {
      onEpochEnd: async (epoch, logs) => {
        try{ self.postMessage({ status: 'progress', epoch: epoch+1, totalEpochs, logs }); }catch(e){}
      }
    } });
    const predTensor = model.predict(tf.tensor2d([[n]]));
    const predArr = await predTensor.array();
    const pred = Math.round(Number(predArr && predArr[0] ? predArr[0][0] : 0));
    // dispose
    try{ xs.dispose(); ys.dispose(); predTensor.dispose(); }catch(e){}
    self.postMessage({ status: 'done', prediction: pred });
  }catch(err){
    self.postMessage({ status: 'error', message: String(err) });
  }
};
